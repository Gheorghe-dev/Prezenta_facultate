import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';

export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  let dbOk = false;
  try {
    await ensureDatabaseSchema(prisma);
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  return NextResponse.json(
    {
      ok: dbOk,
      service: 'attendly',
      db: dbOk ? 'ok' : 'down',
      uptimeMs: Date.now() - startedAt,
    },
    { status: dbOk ? 200 : 503 }
  );
}
