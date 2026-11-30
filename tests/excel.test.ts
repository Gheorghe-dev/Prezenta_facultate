import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  buildAllSheetsExcel,
  buildAttendanceExcel,
  makeUniqueSheetNames,
  normalizeAttendeeName,
  safeExcelText,
  sanitizeSheetName,
  validateAttendeeName,
} from '@/lib/excel';

describe('normalizeAttendeeName', () => {
  it('trims, strips control/zero-width chars, and collapses extra whitespace', () => {
    expect(normalizeAttendeeName('  Alice   Smith  ')).toBe('Alice Smith');
    expect(normalizeAttendeeName('\tBob\n  Jones ')).toBe('Bob Jones');
    expect(normalizeAttendeeName('Ana\u200B Maria\u0000Pop')).toBe('Ana Maria Pop');
  });
});

describe('validateAttendeeName', () => {
  it('accepts valid names including Unicode letters', () => {
    expect(validateAttendeeName('  Ion   Popescu  ')).toEqual({ ok: true, name: 'Ion Popescu' });
    expect(validateAttendeeName('Ștefan-Alexandru Î.')).toEqual({
      ok: true,
      name: 'Ștefan-Alexandru Î.',
    });
  });

  it('rejects empty, non-string, overlong, no-letter, and formula-prefix inputs', () => {
    expect(validateAttendeeName('')).toMatchObject({ ok: false });
    expect(validateAttendeeName('   ')).toMatchObject({ ok: false });
    expect(validateAttendeeName(null)).toMatchObject({ ok: false });
    expect(validateAttendeeName('A'.repeat(121))).toMatchObject({ ok: false });
    expect(validateAttendeeName('12345---')).toMatchObject({ ok: false });
    expect(validateAttendeeName('=CMD()')).toMatchObject({ ok: false });
    expect(validateAttendeeName('+SUM(A1)')).toMatchObject({ ok: false });
    expect(validateAttendeeName('@Evil')).toMatchObject({ ok: false });
    expect(validateAttendeeName('-Alice')).toMatchObject({ ok: false });
  });
});

describe('safeExcelText', () => {
  it('escapes formula prefixes and preserves normal text', () => {
    expect(safeExcelText('=1+1')).toBe("'=1+1");
    expect(safeExcelText('Alice Smith')).toBe('Alice Smith');
  });
});

describe('sanitizeSheetName & makeUniqueSheetNames', () => {
  it('removes illegal Excel sheet characters and truncates to 31 chars', () => {
    expect(sanitizeSheetName('Room: [101]/Test?*')).toBe('Room 101Test');
    expect(sanitizeSheetName('   ')).toBe('Attendance');
    expect(sanitizeSheetName('A'.repeat(40))).toHaveLength(31);
  });

  it('guarantees case-insensitive unique sheet names within 31 chars', () => {
    const names = makeUniqueSheetNames([
      'Attendance',
      'attendance',
      'Attendance',
      'A'.repeat(35),
      'A'.repeat(35),
    ]);
    expect(names).toHaveLength(5);
    expect(names[0]).toBe('Attendance');
    expect(names[1]).toBe('attendance (2)');
    expect(names[2]).toBe('Attendance (3)');
    expect(names[3]).toHaveLength(31);
    expect(names[4]).toHaveLength(31);
    expect(names[4].endsWith(' (2)')).toBe(true);
  });
});

describe('buildAttendanceExcel', () => {
  it('exports names with clickable native Excel checkboxes and preserves zebra styles', async () => {
    const t1 = new Date('2026-11-28T10:00:00Z');
    const t2 = new Date('2026-11-28T10:05:00Z');

    const buf = await buildAttendanceExcel({
      sheetTitle: 'Morning Workshop',
      attendees: [
        { name: 'Alice Smith', checked: true, createdAt: t1 },
        { name: 'Bob Jones', checked: false, createdAt: t2 },
      ],
    });

    expect(buf).toBeInstanceOf(Buffer);
    expect(buf.length).toBeGreaterThan(0);

    // 1. Verify workbook contents via ExcelJS
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect(ws.name).toBe('Morning Workshop');

    expect(ws.getRow(1).getCell(1).value).toBe('Name');
    expect(ws.getRow(1).getCell(2).value).toBe('Checked');
    expect(ws.getRow(1).getCell(3).value).toBe('Registered At');

    expect(ws.getRow(2).getCell(1).value).toBe('Alice Smith');
    expect(ws.getRow(2).getCell(2).value).toBe(true);

    expect(ws.getRow(3).getCell(1).value).toBe('Bob Jones');
    expect(ws.getRow(3).getCell(2).value).toBe(false);

    // 2. Verify OOXML FeaturePropertyBag + xfComplement checkbox metadata
    const zip = await JSZip.loadAsync(buf);

    const fpbXml = await zip.file('xl/featurePropertyBag/featurePropertyBag.xml')?.async('string');
    expect(fpbXml).toBeDefined();
    expect(fpbXml).toContain('type="Checkbox"');
    expect(fpbXml).toContain('type="XFControls"');
    expect(fpbXml).toContain('type="XFComplement"');
    expect(fpbXml).toContain('type="XFComplements"');

    const contentTypes = await zip.file('[Content_Types].xml')?.async('string');
    expect(contentTypes).toContain('application/vnd.ms-excel.featurepropertybag+xml');

    const rels = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
    expect(rels).toContain('relationships/FeaturePropertyBag');
    expect(rels).toContain('featurePropertyBag/featurePropertyBag.xml');

    const sheetXml = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
    expect(sheetXml).toBeDefined();
    const b2Style = sheetXml!.match(/<c\b[^>]*\br="B2"[^>]*\bs="(\d+)"/)?.[1];
    const b3Style = sheetXml!.match(/<c\b[^>]*\br="B3"[^>]*\bs="(\d+)"/)?.[1];
    const a2Style = sheetXml!.match(/<c\b[^>]*\br="A2"[^>]*\bs="(\d+)"/)?.[1];
    const b1Style = sheetXml!.match(/<c\b[^>]*\br="B1"[^>]*\bs="(\d+)"/)?.[1];

    expect(b2Style).toBeDefined();
    expect(b3Style).toBeDefined();
    expect(b2Style).not.toBe(a2Style);
    expect(b2Style).not.toBe(b1Style);

    const stylesXml = await zip.file('xl/styles.xml')?.async('string');
    expect(stylesXml).toContain('{C7286773-470A-42A8-94C5-96B5CB345126}');
    expect(stylesXml).toContain('<xfpb:xfComplement i="0"/>');

    const cellXfsSection = stylesXml!.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] || '';
    const xfs = cellXfsSection.match(/<xf\b[^>]*(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
    expect(xfs[Number(b2Style)]).toContain('<xfpb:xfComplement i="0"/>');
    expect(xfs[Number(b3Style)]).toContain('<xfpb:xfComplement i="0"/>');
    if (a2Style) {
      expect(xfs[Number(a2Style)]).not.toContain('<xfpb:xfComplement');
    }
  });

  it('produces a valid empty workbook when there are no attendees', async () => {
    const buf = await buildAttendanceExcel({
      sheetTitle: 'Empty Sheet',
      attendees: [],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect(ws.name).toBe('Empty Sheet');
    expect(ws.rowCount).toBe(1);
  });
});

describe('buildAllSheetsExcel', () => {
  it('exports multiple sheets into one workbook with unique tab names and checkboxes', async () => {
    const t = new Date('2026-11-30T18:00:00Z');
    const buf = await buildAllSheetsExcel([
      {
        title: 'Session A',
        attendees: [{ name: 'Alice', checked: true, createdAt: t }],
      },
      {
        title: 'Session A',
        attendees: [{ name: 'Bob', checked: false, createdAt: t }],
      },
      {
        title: 'Empty Tab',
        attendees: [],
      },
    ]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Session A', 'Session A (2)', 'Empty Tab']);
    expect(wb.worksheets[0].getRow(2).getCell(1).value).toBe('Alice');
    expect(wb.worksheets[0].getRow(2).getCell(2).value).toBe(true);
    expect(wb.worksheets[1].getRow(2).getCell(1).value).toBe('Bob');
    expect(wb.worksheets[1].getRow(2).getCell(2).value).toBe(false);

    const zip = await JSZip.loadAsync(buf);
    const stylesXml = await zip.file('xl/styles.xml')?.async('string');
    const cellXfsSection = stylesXml!.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] || '';
    const xfs = cellXfsSection.match(/<xf\b[^>]*(?:\/>|>[\s\S]*?<\/xf>)/g) || [];

    for (const sheetNum of [1, 2]) {
      const sheetXml = await zip.file(`xl/worksheets/sheet${sheetNum}.xml`)?.async('string');
      const b2Style = sheetXml!.match(/<c\b[^>]*\br="B2"[^>]*\bs="(\d+)"/)?.[1];
      expect(b2Style).toBeDefined();
      expect(xfs[Number(b2Style)]).toContain('<xfpb:xfComplement i="0"/>');
    }
  });
});
