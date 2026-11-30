import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';
import { checkRateLimit } from '@/lib/rate-limit';
import { validateAttendeeName } from '@/lib/excel';

export const dynamic = 'force-dynamic';

async function findSheetByTokenOrId(rawToken: string) {
  let token = rawToken.trim();
  try {
    token = decodeURIComponent(token).trim();
  } catch {}
  if (!token) return null;

  return prisma.attendanceSheet.findFirst({
    where: {
      OR: [{ token }, { id: token }],
    },
  });
}

export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  try {
    await ensureDatabaseSchema(prisma);
    const sheet = await findSheetByTokenOrId(params.token);

    if (!sheet) {
      return NextResponse.json({ code: 'NOT_FOUND', error: 'Attendance sheet not found.' }, { status: 404 });
    }

    return NextResponse.json({
      id: sheet.id,
      title: sheet.title,
      status: sheet.status,
    });
  } catch (err) {
    console.error('[GET /api/attend/[token]] error:', err);
    return NextResponse.json({ code: 'SERVER_ERROR', error: 'Failed to load attendance sheet.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  try {
    await ensureDatabaseSchema(prisma);

    const forwarded = req.headers.get('x-forwarded-for');
    const clientIp =
      req.headers.get('cf-connecting-ip') ||
      (forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1');
    const rate = checkRateLimit(clientIp, 120, 60000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          code: 'RATE_LIMITED',
          error: 'Too many requests. Please wait a moment and try again.',
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const validation = validateAttendeeName(body?.name);
    if (!validation.ok) {
      return NextResponse.json(
        { code: 'NAME_REQUIRED', error: validation.error },
        { status: 400 }
      );
    }

    const sheet = await findSheetByTokenOrId(params.token);
    if (!sheet) {
      return NextResponse.json(
        { code: 'NOT_FOUND', error: 'Invalid or expired QR code.' },
        { status: 404 }
      );
    }

    if (sheet.status === 'closed') {
      return NextResponse.json(
        {
          code: 'SESSION_CLOSED',
          error: 'Attendance registration is currently closed.',
        },
        { status: 403 }
      );
    }

    const targetLower = validation.name.toLowerCase();
    const { created, attendee } = await prisma.$transaction(async (tx) => {
      const existingAttendees = await tx.attendee.findMany({
        where: { sheetId: sheet.id },
        orderBy: { createdAt: 'asc' },
      });

      const existing = existingAttendees.find((a) => a.name.toLowerCase() === targetLower);
      if (existing) {
        return { created: false, attendee: existing };
      }

      const inserted = await tx.attendee.create({
        data: {
          sheetId: sheet.id,
          name: validation.name,
          checked: false,
        },
      });
      return { created: true, attendee: inserted };
    });

    if (!created) {
      return NextResponse.json({
        code: 'ALREADY_REGISTERED',
        message: 'Your name is already registered on this sheet.',
        sheetTitle: sheet.title,
        attendee,
      });
    }

    return NextResponse.json(
      {
        code: 'SUCCESS',
        message: 'Attendance registered!',
        sheetTitle: sheet.title,
        attendee,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/attend/[token]] error:', err);
    return NextResponse.json(
      { code: 'SERVER_ERROR', error: 'Internal server error. Please try again.' },
      { status: 500 }
    );
  }
}
