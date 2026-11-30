import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';
import { buildAttendanceExcel } from '@/lib/excel';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const sheet = await prisma.attendanceSheet.findUnique({
      where: { id: params.id },
      include: {
        attendees: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!sheet) {
      return NextResponse.json({ error: 'Sheet not found' }, { status: 404 });
    }

    const buffer = await buildAttendanceExcel({
      sheetTitle: sheet.title,
      attendees: sheet.attendees,
    });

    const slug =
      sheet.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'attendance';
    const datePart = new Date(sheet.createdAt).toISOString().split('T')[0];

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${slug}-${datePart}.xlsx"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[GET /api/sheets/[id]/export] error:', err);
    return NextResponse.json({ error: 'Failed to export Excel file.' }, { status: 500 });
  }
}
