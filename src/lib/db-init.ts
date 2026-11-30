import { PrismaClient } from '@prisma/client';

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "AttendanceSheet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceSheet_token_key" ON "AttendanceSheet"("token")`,
  `CREATE INDEX IF NOT EXISTS "AttendanceSheet_status_idx" ON "AttendanceSheet"("status")`,
  `CREATE INDEX IF NOT EXISTS "AttendanceSheet_createdAt_idx" ON "AttendanceSheet"("createdAt")`,

  `CREATE TABLE IF NOT EXISTS "Attendee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sheetId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "checked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Attendee_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "AttendanceSheet" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "Attendee_sheetId_idx" ON "Attendee"("sheetId")`,
  `CREATE INDEX IF NOT EXISTS "Attendee_createdAt_idx" ON "Attendee"("createdAt")`,
];

let initPromise: Promise<void> | null = null;

export async function ensureDatabaseSchema(prisma: PrismaClient): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const result = await prisma.$queryRawUnsafe<{ count: number }[]>(
        "SELECT count(*) as count FROM sqlite_master WHERE type='table' AND name='AttendanceSheet'"
      );

      const tableExists = Array.isArray(result) && result[0] && Number(result[0].count) > 0;

      if (!tableExists) {
        console.log('[Database] Initializing SQLite tables on fresh database...');
        for (const sql of DDL_STATEMENTS) {
          await prisma.$executeRawUnsafe(sql);
        }
        console.log('[Database] Schema successfully created.');
      }
    } catch (err) {
      initPromise = null;
      console.warn('[Database] ensureDatabaseSchema notice:', (err as Error).message);
    }
  })();

  return initPromise;
}
