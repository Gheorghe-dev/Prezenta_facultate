'use client';

import * as React from 'react';
import { Globe, Wifi, Copy, Check, ExternalLink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { copyToClipboard } from '@/lib/utils';

interface TunnelStatus {
  tunnelUrl: string | null;
  lanUrl: string | null;
  localUrl: string;
  bestUrl: string;
  isWorldwide: boolean;
  mode: 'worldwide' | 'lan' | 'local';
}

export function NetworkStatusPill({ scanUrl }: { scanUrl?: string }) {
  const [status, setStatus] = React.useState<TunnelStatus | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const pollCountRef = React.useRef(0);

  const fetchStatus = React.useCallback(async () => {
    try {
      const res = await fetch('/api/tunnel', { cache: 'no-store' });
      if (res.ok) {
        const data: TunnelStatus = await res.json();
        setStatus(data);
        return data;
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
    return null;
  }, []);

  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    async function tick() {
      const data = await fetchStatus();
      if (cancelled) return;
      pollCountRef.current += 1;
      const delay = data?.isWorldwide || pollCountRef.current >= 10 ? 20000 : 3000;
      timer = setTimeout(tick, delay);
    }

    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [fetchStatus]);

  const handleCopy = async (urlToCopy: string) => {
    const ok = await copyToClipboard(urlToCopy);
    if (ok) {
      setCopied(true);
      toast.success('Check-in link copied!', {
        description: 'Share this link so people can enter their name.',
      });
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error('Could not copy link automatically.');
    }
  };

  if (loading && !status) {
    return (
      <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-muted/60 text-muted-foreground border border-border">
        <RefreshCw className="w-3 h-3 animate-spin text-accent" />
        <span>Checking network…</span>
      </div>
    );
  }

  const fallbackOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const baseAccessUrl = status?.bestUrl || fallbackOrigin;
  const shareUrl = scanUrl || baseAccessUrl;
  const isWorldwide = status?.isWorldwide;
  let displayHost = '';
  try {
    const parsed = new URL(baseAccessUrl);
    displayHost = isWorldwide ? parsed.hostname : parsed.host;
  } catch {
    displayHost = baseAccessUrl;
  }

  return (
    <div className="flex items-center gap-1.5">
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium border transition-colors ${
          isWorldwide
            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
            : status?.lanUrl
            ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20'
            : 'bg-muted/80 text-muted-foreground border-border'
        }`}
        title={
          isWorldwide
            ? 'Worldwide Tunnel Active: Works on any Wi-Fi and mobile network.'
            : 'Local Wi-Fi: Devices must be on your local network.'
        }
      >
        {isWorldwide ? (
          <Globe className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
        ) : (
          <Wifi className="w-3.5 h-3.5 text-sky-500" />
        )}
        <span className="hidden md:inline font-semibold">
          {isWorldwide ? 'Any Wi-Fi' : 'Local Wi-Fi'}
        </span>
        <span className="hidden lg:inline text-[11px] opacity-80">({displayHost})</span>
      </div>

      <button
        type="button"
        onClick={() => handleCopy(shareUrl)}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono bg-card hover:bg-muted border border-border text-foreground transition-colors shadow-xs"
        title="Copy check-in link"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-500" />
            <span className="text-[11px] font-medium text-emerald-500 hidden sm:inline">Copied</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[11px] font-medium hidden sm:inline">Copy Link</span>
          </>
        )}
      </button>

      <a
        href={shareUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="hidden sm:inline-flex p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors"
        title="Open check-in page in new tab"
      >
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}
