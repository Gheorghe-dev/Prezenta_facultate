import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AttendanceApp } from '@/components/AttendanceApp';
import { isPublicTunnelRequest } from '@/lib/request-guard';
import { prisma } from '@/lib/prisma';
import { ensureDatabaseSchema } from '@/lib/db-init';
import { Lock } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const hdrs = headers();

  if (isPublicTunnelRequest(hdrs)) {
    await ensureDatabaseSchema(prisma);
    const openSheet = await prisma.attendanceSheet.findFirst({
      where: { status: 'open' },
      orderBy: { createdAt: 'desc' },
    });

    if (openSheet) {
      redirect(`/attend/${openSheet.token}`);
    }

    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="w-full max-w-[400px] rounded-card border border-border bg-card p-7 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-muted text-muted-foreground flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-xl font-semibold text-foreground">
            No Open Attendance Session
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Please scan an active QR code when the organizer opens attendance.
          </p>
        </div>
      </div>
    );
  }

  return <AttendanceApp />;
}
