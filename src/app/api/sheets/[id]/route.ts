import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';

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

    return NextResponse.json(sheet);
  } catch (err) {
    console.error('[GET /api/sheets/[id]] error:', err);
    return NextResponse.json({ error: 'Failed to load sheet.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const existing = await prisma.attendanceSheet.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Sheet not found' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const dataToUpdate: { title?: string; status?: string } = {};

    if (typeof body?.title === 'string' && body.title.trim()) {
      dataToUpdate.title = body.title.trim().slice(0, 120);
    }
    if (body?.status === 'open' || body?.status === 'closed') {
      dataToUpdate.status = body.status;
    }

    if (typeof body?.checkAll === 'boolean') {
      await prisma.attendee.updateMany({
        where: { sheetId: params.id },
        data: { checked: body.checkAll },
      });
    }

    const updated =
      Object.keys(dataToUpdate).length > 0
        ? await prisma.attendanceSheet.update({
            where: { id: params.id },
            data: dataToUpdate,
            include: { attendees: { orderBy: { createdAt: 'asc' } } },
          })
        : await prisma.attendanceSheet.findUnique({
            where: { id: params.id },
            include: { attendees: { orderBy: { createdAt: 'asc' } } },
          });

    return NextResponse.json(updated);
  } catch (err) {
    console.error('[PATCH /api/sheets/[id]] error:', err);
    return NextResponse.json({ error: 'Failed to update sheet.' }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const existing = await prisma.attendanceSheet.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Sheet not found' }, { status: 404 });
    }

    await prisma.attendanceSheet.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[DELETE /api/sheets/[id]] error:', err);
    return NextResponse.json({ error: 'Failed to delete sheet.' }, { status: 500 });
  }
}
