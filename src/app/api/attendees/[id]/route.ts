import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';
import { validateAttendeeName } from '@/lib/excel';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const existing = await prisma.attendee.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Attendee not found' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const dataToUpdate: { checked?: boolean; name?: string } = {};

    if (typeof body?.checked === 'boolean') {
      dataToUpdate.checked = body.checked;
    }

    if (body?.name !== undefined) {
      const validation = validateAttendeeName(body.name);
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
      }

      const siblings = await prisma.attendee.findMany({
        where: { sheetId: existing.sheetId, id: { not: existing.id } },
        select: { name: true },
      });
      const targetLower = validation.name.toLowerCase();
      if (siblings.some((s) => s.name.toLowerCase() === targetLower)) {
        return NextResponse.json(
          { error: `"${validation.name}" is already on this sheet.` },
          { status: 409 }
        );
      }
      dataToUpdate.name = validation.name;
    }

    if (Object.keys(dataToUpdate).length === 0) {
      return NextResponse.json(existing);
    }

    const updated = await prisma.attendee.update({
      where: { id: params.id },
      data: dataToUpdate,
    });

    return NextResponse.json(updated);
  } catch (err) {
    console.error('[PATCH /api/attendees/[id]] error:', err);
    return NextResponse.json({ error: 'Failed to update attendee.' }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const existing = await prisma.attendee.findUnique({
      where: { id: params.id },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Attendee not found' }, { status: 404 });
    }

    await prisma.attendee.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[DELETE /api/attendees/[id]] error:', err);
    return NextResponse.json({ error: 'Failed to delete attendee.' }, { status: 500 });
  }
}
