import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';

export const dynamic = 'force-dynamic';

function defaultSheetTitle(): string {
  return `Attendance — ${new Date().toLocaleDateString('en-GB')}`;
}

export async function GET() {
  try {
    await ensureDatabaseSchema(prisma);
    let sheets = await prisma.attendanceSheet.findMany({
      include: {
        _count: { select: { attendees: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (sheets.length === 0) {
      const created = await prisma.attendanceSheet.create({
        data: {
          title: defaultSheetTitle(),
          status: 'open',
        },
        include: {
          _count: { select: { attendees: true } },
        },
      });
      sheets = [created];
    }

    return NextResponse.json(sheets);
  } catch (err) {
    console.error('[GET /api/sheets] error:', err);
    return NextResponse.json({ error: 'Failed to load attendance sheets.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureDatabaseSchema(prisma);
    const body = await req.json().catch(() => ({}));
    const rawTitle = typeof body?.title === 'string' ? body.title.trim() : '';
    const title = rawTitle ? rawTitle.slice(0, 120) : defaultSheetTitle();

    const sheet = await prisma.attendanceSheet.create({
      data: {
        title,
        status: 'open',
      },
      include: {
        _count: { select: { attendees: true } },
      },
    });

    return NextResponse.json(sheet, { status: 201 });
  } catch (err) {
    console.error('[POST /api/sheets] error:', err);
    return NextResponse.json({ error: 'Failed to create attendance sheet.' }, { status: 500 });
  }
}
