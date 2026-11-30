import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  await ensureDatabaseSchema(prisma);

  const encoder = new TextEncoder();
  let intervalId: ReturnType<typeof setInterval>;

  const stream = new ReadableStream({
    start(controller) {
      async function sendUpdate() {
        try {
          const sheet = await prisma.attendanceSheet.findUnique({
            where: { id: params.id },
            include: {
              attendees: {
                orderBy: { createdAt: 'asc' },
              },
            },
          });

          if (!sheet) return;

          const payload = {
            status: sheet.status,
            title: sheet.title,
            attendees: sheet.attendees.map((a) => ({
              id: a.id,
              sheetId: a.sheetId,
              name: a.name,
              checked: a.checked,
              createdAt: a.createdAt.toISOString(),
            })),
          };

          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch (err) {
          console.error('[SSE stream error]', err);
          clearInterval(intervalId);
          try {
            controller.close();
          } catch {}
        }
      }

      controller.enqueue(encoder.encode(': connected\n\n'));
      sendUpdate();
      intervalId = setInterval(sendUpdate, 2000);

      req.signal.addEventListener('abort', () => {
        clearInterval(intervalId);
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      clearInterval(intervalId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform, no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
