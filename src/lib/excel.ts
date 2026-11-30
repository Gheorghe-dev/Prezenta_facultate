import ExcelJS from 'exceljs';
import JSZip from 'jszip';

export interface AttendeeExportRow {
  name: string;
  checked: boolean;
  createdAt: Date | string;
}

const FEATURE_PROPERTY_BAG_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<FeaturePropertyBags xmlns="http://schemas.microsoft.com/office/spreadsheetml/2022/featurepropertybag">
  <bag type="Checkbox"/>
  <bag type="XFControls">
    <bagId k="CellControl">0</bagId>
  </bag>
  <bag type="XFComplement">
    <bagId k="XFControls">1</bagId>
  </bag>
  <bag type="XFComplements" extRef="XFComplementsMapperExtRef">
    <a k="MappedFeaturePropertyBags">
      <bagId>2</bagId>
    </a>
  </bag>
</FeaturePropertyBags>`;

const CHECKBOX_EXT_XML =
  '<ext uri="{C7286773-470A-42A8-94C5-96B5CB345126}" xmlns:xfpb="http://schemas.microsoft.com/office/spreadsheetml/2022/featurepropertybag"><xfpb:xfComplement i="0"/></ext>';

const CONTROL_AND_ZERO_WIDTH_RE = /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g;
const HAS_LETTER_RE = /\p{L}/u;
const FORMULA_PREFIX_RE = /^[=+\-@]/;

export function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:\[\]]/g, '').trim();
  if (!cleaned) return 'Attendance';
  return cleaned.slice(0, 31);
}

export function makeUniqueSheetNames(titles: string[]): string[] {
  const used = new Set<string>();
  return titles.map((raw) => {
    const base = sanitizeSheetName(raw);
    if (!used.has(base.toLowerCase())) {
      used.add(base.toLowerCase());
      return base;
    }

    let counter = 2;
    while (true) {
      const suffix = ` (${counter})`;
      const candidate = `${base.slice(0, Math.max(1, 31 - suffix.length)).trimEnd()}${suffix}`;
      if (!used.has(candidate.toLowerCase())) {
        used.add(candidate.toLowerCase());
        return candidate;
      }
      counter += 1;
    }
  });
}

export function normalizeAttendeeName(raw: string): string {
  return raw
    .replace(CONTROL_AND_ZERO_WIDTH_RE, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function validateAttendeeName(
  raw: unknown
): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Please enter your name.' };
  }
  const name = normalizeAttendeeName(raw);
  if (name.length < 1 || name.length > 120) {
    return { ok: false, error: 'Name must be between 1 and 120 characters.' };
  }
  if (FORMULA_PREFIX_RE.test(name)) {
    return { ok: false, error: 'Name cannot start with =, +, -, or @.' };
  }
  if (!HAS_LETTER_RE.test(name)) {
    return { ok: false, error: 'Please enter a valid name containing letters.' };
  }
  return { ok: true, name };
}

export function safeExcelText(value: string): string {
  if (FORMULA_PREFIX_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

function appendCheckboxExtToXf(xfXml: string): string {
  if (xfXml.endsWith('/>')) {
    return `${xfXml.slice(0, -2)}><extLst>${CHECKBOX_EXT_XML}</extLst></xf>`;
  }
  if (xfXml.includes('</extLst>')) {
    return xfXml.replace('</extLst>', `${CHECKBOX_EXT_XML}</extLst>`);
  }
  return xfXml.replace(/<\/xf>$/, `<extLst>${CHECKBOX_EXT_XML}</extLst></xf>`);
}

function populateWorksheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  attendees: AttendeeExportRow[]
): void {
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'Name', key: 'name', width: 36 },
    { header: 'Checked', key: 'checked', width: 14 },
    { header: 'Registered At', key: 'registeredAt', width: 22 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F1B2D' },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 2 ? 'center' : 'left',
    };
  });

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  };

  for (let i = 0; i < attendees.length; i++) {
    const attendee = attendees[i];
    const row = sheet.addRow({
      name: safeExcelText(attendee.name),
      checked: Boolean(attendee.checked),
      registeredAt: new Date(attendee.createdAt).toLocaleString('en-GB'),
    });
    row.height = 22;
    const isEven = i % 2 === 1;

    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNumber === 2 ? 'center' : 'left',
      };
      if (isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
    });
  }

  sheet.autoFilter = { from: 'A1', to: 'C1' };
}

async function injectExcelCheckboxes(buffer: Buffer, sheetRowCounts: number[]): Promise<Buffer> {
  if (sheetRowCounts.every((count) => count <= 0)) return buffer;

  const zip = await JSZip.loadAsync(buffer);
  const stylesFile = zip.file('xl/styles.xml');
  if (!stylesFile) return buffer;

  let stylesXml = await stylesFile.async('string');
  const cellXfsRegex = /(<cellXfs\b[^>]*>)([\s\S]*?)(<\/cellXfs>)/;
  const cellXfsMatch = stylesXml.match(cellXfsRegex);
  if (!cellXfsMatch) return buffer;

  const [fullCellXfs, openTag, innerCellXfs, closeTag] = cellXfsMatch;
  const xfMatches: string[] = Array.from(
    innerCellXfs.match(/<xf\b[^>]*(?:\/>|>[\s\S]*?<\/xf>)/g) ?? []
  );
  if (xfMatches.length === 0) return buffer;

  // 1. Add modern Excel 365 FeaturePropertyBag part for native in-cell checkboxes
  zip.file('xl/featurePropertyBag/featurePropertyBag.xml', FEATURE_PROPERTY_BAG_XML);

  // 2. Register Content Type
  const contentTypesFile = zip.file('[Content_Types].xml');
  if (contentTypesFile) {
    let contentTypes = await contentTypesFile.async('string');
    if (!contentTypes.includes('/xl/featurePropertyBag/featurePropertyBag.xml')) {
      contentTypes = contentTypes.replace(
        '</Types>',
        '<Override PartName="/xl/featurePropertyBag/featurePropertyBag.xml" ContentType="application/vnd.ms-excel.featurepropertybag+xml"/></Types>'
      );
      zip.file('[Content_Types].xml', contentTypes);
    }
  }

  // 3. Register Workbook Relationship
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');
  if (relsFile) {
    let relsXml = await relsFile.async('string');
    if (!relsXml.includes('featurePropertyBag/featurePropertyBag.xml')) {
      let maxId = 0;
      const idMatches = relsXml.matchAll(/Id="rId(\d+)"/g);
      for (const m of idMatches) {
        const n = Number(m[1]);
        if (n > maxId) maxId = n;
      }
      const nextRel = `<Relationship Id="rId${maxId + 1}" Type="http://schemas.microsoft.com/office/2022/11/relationships/FeaturePropertyBag" Target="featurePropertyBag/featurePropertyBag.xml"/>`;
      relsXml = relsXml.replace('</Relationships>', `${nextRel}</Relationships>`);
      zip.file('xl/_rels/workbook.xml.rels', relsXml);
    }
  }

  // 4. Clone each distinct Column B style index once (preserving zebra shading) and update sheets
  const styleMap = new Map<number, number>();
  const addedXfs: string[] = [];

  for (let sheetIdx = 0; sheetIdx < sheetRowCounts.length; sheetIdx++) {
    const rowCount = sheetRowCounts[sheetIdx];
    if (rowCount <= 0) continue;

    const sheetPath = `xl/worksheets/sheet${sheetIdx + 1}.xml`;
    const sheetFile = zip.file(sheetPath);
    if (!sheetFile) continue;

    let sheetXml = await sheetFile.async('string');
    const maxRow = rowCount + 1;

    sheetXml = sheetXml.replace(/<c\b([^>]*\br="B(\d+)"[^>]*)>/g, (full, attrs, rowNumStr) => {
      const rowNum = Number(rowNumStr);
      if (rowNum < 2 || rowNum > maxRow) return full;

      const styleMatch = attrs.match(/\bs="(\d+)"/);
      const origStyleIdx = styleMatch ? Number(styleMatch[1]) : 0;

      let mappedIdx = styleMap.get(origStyleIdx);
      if (mappedIdx === undefined) {
        const baseXf = xfMatches[origStyleIdx] ?? xfMatches[0];
        const checkboxXf = appendCheckboxExtToXf(baseXf);
        mappedIdx = xfMatches.length;
        xfMatches.push(checkboxXf);
        addedXfs.push(checkboxXf);
        styleMap.set(origStyleIdx, mappedIdx);
      }

      if (styleMatch) {
        return `<c${attrs.replace(/\bs="\d+"/, `s="${mappedIdx}"`)}>`;
      }
      return `<c${attrs} s="${mappedIdx}">`;
    });

    zip.file(sheetPath, sheetXml);
  }

  // 5. Commit updated cellXfs count and cloned checkbox styles into styles.xml
  const totalCount = xfMatches.length;
  const updatedOpenTag = /\bcount="\d+"/.test(openTag)
    ? openTag.replace(/\bcount="\d+"/, `count="${totalCount}"`)
    : openTag.replace(/>$/, ` count="${totalCount}">`);

  const updatedCellXfs = `${updatedOpenTag}${innerCellXfs}${addedXfs.join('')}${closeTag}`;
  stylesXml = stylesXml.replace(fullCellXfs, updatedCellXfs);
  zip.file('xl/styles.xml', stylesXml);

  return Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}

export async function buildAttendanceExcel({
  sheetTitle,
  attendees,
}: {
  sheetTitle: string;
  attendees: AttendeeExportRow[];
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  populateWorksheet(workbook, sanitizeSheetName(sheetTitle), attendees);

  const rawBuffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return injectExcelCheckboxes(rawBuffer, [attendees.length]);
}

export async function buildAllSheetsExcel(
  sheets: Array<{ title: string; attendees: AttendeeExportRow[] }>
): Promise<Buffer> {
  if (sheets.length === 0) {
    return buildAttendanceExcel({ sheetTitle: 'Attendance', attendees: [] });
  }

  const workbook = new ExcelJS.Workbook();
  const uniqueNames = makeUniqueSheetNames(sheets.map((s) => s.title));

  for (let i = 0; i < sheets.length; i++) {
    populateWorksheet(workbook, uniqueNames[i], sheets[i].attendees);
  }

  const rawBuffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return injectExcelCheckboxes(
    rawBuffer,
    sheets.map((s) => s.attendees.length)
  );
}
