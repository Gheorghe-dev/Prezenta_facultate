import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';
import { buildAllSheetsExcel } from '@/lib/excel';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureDatabaseSchema(prisma);
    const sheets = await prisma.attendanceSheet.findMany({
      include: {
        attendees: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const buffer = await buildAllSheetsExcel(sheets);
    const datePart = new Date().toISOString().split('T')[0];

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="attendly-all-sheets-${datePart}.xlsx"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[GET /api/sheets/export] error:', err);
    return NextResponse.json({ error: 'Failed to export Excel workbook.' }, { status: 500 });
  }
}
