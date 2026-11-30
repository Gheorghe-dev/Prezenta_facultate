import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';
import { validateAttendeeName } from '@/lib/excel';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const sheet = await prisma.attendanceSheet.findUnique({
      where: { id: params.id },
    });
    if (!sheet) {
      return NextResponse.json({ error: 'Sheet not found' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const validation = validateAttendeeName(body?.name);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const targetLower = validation.name.toLowerCase();
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.attendee.findMany({
        where: { sheetId: sheet.id },
        select: { id: true, name: true },
      });
      const duplicate = existing.find((a) => a.name.toLowerCase() === targetLower);
      if (duplicate) {
        return { duplicate: true as const };
      }

      const attendee = await tx.attendee.create({
        data: {
          sheetId: sheet.id,
          name: validation.name,
          checked: typeof body?.checked === 'boolean' ? body.checked : false,
        },
      });
      return { duplicate: false as const, attendee };
    });

    if (result.duplicate) {
      return NextResponse.json(
        { error: `"${validation.name}" is already on this sheet.` },
        { status: 409 }
      );
    }

    return NextResponse.json(result.attendee, { status: 201 });
  } catch (err) {
    console.error('[POST /api/sheets/[id]/attendees] error:', err);
    return NextResponse.json({ error: 'Failed to add attendee.' }, { status: 500 });
  }
}
