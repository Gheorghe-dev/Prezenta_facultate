import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { QrCode, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 relative overflow-hidden">
      <Card className="max-w-md w-full p-8 text-center relative z-10 shadow-lg border-border space-y-6">
        <div className="w-16 h-16 rounded-full bg-accent-soft text-accent mx-auto flex items-center justify-center border border-accent/20">
          <QrCode className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <span className="font-mono text-xs uppercase tracking-widest text-accent font-semibold">
            404 · Not Found
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Page Not Found
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The attendance sheet you are looking for does not exist or has been deleted.
          </p>
        </div>

        <div className="pt-2 flex justify-center">
          <Link href="/">
            <Button variant="accent" size="md" className="gap-2">
              <Home className="w-4 h-4" />
              <span>Go to Attendance Sheet</span>
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
