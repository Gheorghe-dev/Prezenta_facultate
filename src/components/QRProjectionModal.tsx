'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Smartphone, X, Maximize2, Minimize2, Lock } from 'lucide-react';
import { copyToClipboard } from '@/lib/utils';
import { toast } from 'sonner';

export interface QRProjectionModalProps {
  open: boolean;
  onClose: () => void;
  qrDataUrl: string;
  publicUrl: string;
  title: string;
  count: number;
  isOpen: boolean;
  recentNames?: string[];
}

export function QRProjectionModal({
  open,
  onClose,
  qrDataUrl,
  publicUrl,
  title,
  count,
  isOpen,
  recentNames = [],
}: QRProjectionModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [copied, setCopied] = useState(false);
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        if (containerRef.current?.requestFullscreen) {
          await containerRef.current.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {}
  };

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        onClose();
      }
    };
    if (open) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const handleMouseMove = () => {
    setShowControls(true);
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    hideControlsTimerRef.current = setTimeout(() => {
      setShowControls(false);
    }, 3000);
  };

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="fixed inset-0 z-50 bg-[#0B1220] text-[#EDE9E0] flex flex-col justify-between p-5 sm:p-10 select-none overflow-y-auto"
      style={{
        backgroundImage: 'radial-gradient(ellipse at center, #111A2B 0%, #0B1220 85%)',
      }}
    >
      <div
        className={`flex items-center justify-between gap-3 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <span className="font-serif text-lg sm:text-xl font-semibold text-[#EDE9E0] tracking-tight truncate">
          {title}
        </span>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-input bg-white/10 hover:bg-white/20 text-[#EDE9E0] transition-colors"
            title="Toggle Fullscreen"
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-input bg-white/10 hover:bg-white/20 text-[#EDE9E0] transition-colors"
            title="Close Projection (Esc)"
            aria-label="Close Projection"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row items-center justify-center gap-5 sm:gap-8 lg:gap-16 my-auto max-w-6xl mx-auto w-full py-2">
        <div className="relative flex-shrink-0">
          <div className="bg-[#FFFFFF] p-4 sm:p-8 rounded-[24px] shadow-2xl flex items-center justify-center transition-all duration-300 w-[min(42vh,72vw)] h-[min(42vh,72vw)] lg:w-[min(58vh,42vw)] lg:h-[min(58vh,42vw)] max-w-[500px] max-h-[500px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt="Attendance QR Code"
              className={`w-full h-full object-contain transition-opacity duration-300 ${
                !isOpen ? 'opacity-15 blur-[1px]' : 'opacity-100'
              }`}
              style={{ imageRendering: 'pixelated' }}
            />

            {!isOpen && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 rounded-[24px] backdrop-blur-[2px] p-6 text-center text-white space-y-2">
                <Lock className="w-10 h-10 text-[#C9A56B] mb-2" />
                <h3 className="font-serif text-2xl font-bold tracking-tight text-white">
                  Registration Closed
                </h3>
                <p className="text-xs text-neutral-300 max-w-xs leading-relaxed">
                  New check-ins are currently paused.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-5 w-full max-w-sm">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-[#C9A56B]">
            <Smartphone className="w-4 h-4 text-[#C9A56B]" />
            <span className="font-semibold uppercase tracking-wider">
              Scan &amp; Enter Your Name
            </span>
          </div>

          <div className="space-y-1">
            <div className="font-serif text-6xl sm:text-8xl font-bold tracking-tight text-white tabular-nums">
              {count}
            </div>
            <p className="font-mono text-sm uppercase tracking-widest text-[#C9A56B] font-semibold">
              {count === 1 ? 'person registered' : 'people registered'}
            </p>
          </div>

          {recentNames.length > 0 && (
            <div className="w-full space-y-1.5 text-left">
              <div className="text-[11px] font-mono text-emerald-400 uppercase tracking-wider flex items-center gap-1.5 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Latest Check-ins</span>
              </div>
              <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                {recentNames.slice(0, 5).map((name, idx) => (
                  <div
                    key={`${name}-${idx}`}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200 font-medium truncate"
                  >
                    ✓ {name}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-white/10 w-full">
            <p className="text-[11px] font-mono text-[#9AA4B5] mb-1.5">Direct link:</p>
            <button
              type="button"
              onClick={async () => {
                if (publicUrl) {
                  const ok = await copyToClipboard(publicUrl);
                  if (ok) {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } else {
                    toast.error('Could not copy link.');
                  }
                }
              }}
              className="w-full text-left font-mono text-xs text-[#EDE9E0] font-semibold truncate bg-white/5 hover:bg-white/10 p-2.5 rounded-input border border-white/10 transition-colors flex items-center justify-between group cursor-pointer"
            >
              <span className="truncate">{publicUrl}</span>
              <span className="text-[10px] text-[#C9A56B] ml-2 shrink-0 group-hover:underline">
                {copied ? '✓ Copied' : 'Copy'}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono text-[#9AA4B5] pt-2">
        <span>Press Esc to exit fullscreen</span>
      </div>
    </div>
  );
}
