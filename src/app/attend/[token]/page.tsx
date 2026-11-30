'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { Logo } from '@/components/branding/Logo';
import { formatTime } from '@/lib/utils';
import { ArrowRight, Loader2, Lock, XCircle, AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';

interface SheetMeta {
  id: string;
  title: string;
  status: string;
}

interface RegisteredAttendee {
  id: string;
  name: string;
  checked: boolean;
  createdAt: string;
}

export default function AttendPage() {
  const params = useParams();
  const token = params.token as string;

  const [meta, setMeta] = useState<SheetMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [metaError, setMetaError] = useState('');
  const [isNetworkError, setIsNetworkError] = useState(false);

  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [registered, setRegistered] = useState<{
    attendee: RegisteredAttendee;
    alreadyRegistered: boolean;
  } | null>(null);

  const loadMeta = useCallback(() => {
    setLoading(true);
    setMetaError('');
    setIsNetworkError(false);

    fetch(`/api/attend/${token}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data.code === 'NOT_FOUND' || data.error) {
          setMetaError(data.error || 'Attendance sheet not found.');
        } else {
          setMeta(data);
        }
      })
      .catch(() => {
        setIsNetworkError(true);
        setMetaError('Could not connect to server.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = name.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;

    setErrorMsg('');
    setSubmitting(true);

    try {
      const res = await fetch(`/api/attend/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleaned }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.code === 'SESSION_CLOSED') {
          setMeta((prev) => (prev ? { ...prev, status: 'closed' } : prev));
        }
        setErrorMsg(data.error || 'Could not register your attendance.');
        return;
      }

      setRegistered({
        attendee: data.attendee,
        alreadyRegistered: data.code === 'ALREADY_REGISTERED',
      });

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([40, 50, 40]);
        } catch {}
      }
    } catch {
      setErrorMsg('Connection error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-accent" />
        <p className="text-xs font-mono text-muted-foreground">Loading…</p>
      </div>
    );
  }

  if (metaError || !meta) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-[400px] rounded-card border border-border bg-card p-7 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-danger-soft text-danger flex items-center justify-center mx-auto">
            <XCircle className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-xl font-semibold text-foreground">
            {isNetworkError ? 'Connection Error' : 'Invalid QR Code'}
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {metaError || 'This attendance sheet was not found.'}
          </p>
          {isNetworkError && (
            <button
              type="button"
              onClick={loadMeta}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-input bg-accent text-white text-xs font-semibold hover:bg-accent/90 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (meta.status === 'closed' && !registered) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-[400px] rounded-card border border-border bg-card p-7 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-muted text-muted-foreground flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-xl font-semibold text-foreground">
            Registration Closed
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Attendance for <span className="font-semibold text-foreground">{meta.title}</span> is currently closed.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[400px] space-y-6">
        <div className="text-center space-y-2">
          <Logo size="sm" className="mx-auto" />
          <h1 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            {meta.title}
          </h1>
        </div>

        <div className="rounded-card border border-border bg-card p-6 sm:p-7 shadow-md">
          {registered ? (
            <div className="text-center space-y-5 py-2">
              <div className="w-14 h-14 rounded-full bg-success-soft text-success flex items-center justify-center mx-auto border border-success/30">
                <CheckCircle2 className="w-7 h-7" />
              </div>

              <div className="space-y-1">
                <h2 className="font-serif text-xl font-bold text-foreground">
                  {registered.alreadyRegistered
                    ? 'Already Registered'
                    : 'Attendance Registered!'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Your name is now on the attendance sheet.
                </p>
              </div>

              <div className="p-4 rounded-card bg-muted/40 border border-border text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Name:</span>
                  <span className="font-semibold text-foreground">{registered.attendee.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Time:</span>
                  <span className="font-mono text-success font-medium">
                    {formatTime(registered.attendee.createdAt)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setRegistered(null);
                  setName('');
                  setErrorMsg('');
                }}
                className="text-xs font-medium text-accent hover:underline"
              >
                Register another name
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-serif text-lg font-semibold text-foreground">
                  Register Attendance
                </h2>
                <p className="text-xs text-muted-foreground">
                  Write your name below to check in.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-card bg-danger-soft text-danger border border-danger/20 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="attendee-name" className="block text-xs font-medium text-foreground">
                  Your Name
                </label>
                <input
                  id="attendee-name"
                  type="text"
                  required
                  autoFocus
                  autoComplete="name"
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="flex min-h-[48px] w-full rounded-input border border-input bg-card px-3.5 py-3 text-base text-foreground placeholder:text-muted-foreground hover:border-accent/50 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20 focus-visible:outline-none transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !name.trim()}
                className="w-full min-h-[48px] rounded-input bg-accent text-white dark:text-neutral-900 font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-accent/90 active:scale-[0.98] transition-all shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <span>Register Attendance</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
