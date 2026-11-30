'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Logo } from '@/components/branding/Logo';
import { ThemeToggle } from '@/components/shell/ThemeToggle';
import { NetworkStatusPill } from '@/components/shell/NetworkStatusPill';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LiveBadge } from '@/components/ui/LiveBadge';
import { QRProjectionModal } from '@/components/QRProjectionModal';
import { formatTime, copyToClipboard } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Download,
  Maximize2,
  Copy,
  Check,
  Plus,
  Trash2,
  Lock,
  Unlock,
  FileSpreadsheet,
  QrCode,
  Loader2,
  UserPlus,
  Pencil,
  Search,
  X,
} from 'lucide-react';

interface AttendeeItem {
  id: string;
  sheetId: string;
  name: string;
  checked: boolean;
  createdAt: string;
}

interface SheetSummary {
  id: string;
  title: string;
  token: string;
  status: string;
  createdAt: string;
  _count?: { attendees: number };
}

interface SheetDetail extends SheetSummary {
  attendees: AttendeeItem[];
}

interface QrData {
  qr: string;
  url: string;
  lanUrl?: string | null;
  isWorldwide?: boolean;
  baseUrl?: string;
}

export function AttendanceApp() {
  const [sheets, setSheets] = useState<SheetSummary[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<string | null>(null);
  const [activeSheet, setActiveSheet] = useState<SheetDetail | null>(null);
  const [qrData, setQrData] = useState<QrData | null>(null);
  const [loading, setLoading] = useState(true);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [manualName, setManualName] = useState('');
  const [addingManual, setAddingManual] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingAttendeeId, setEditingAttendeeId] = useState<string | null>(null);
  const [attendeeNameDraft, setAttendeeNameDraft] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [exportingSheet, setExportingSheet] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);
  const [projectionOpen, setProjectionOpen] = useState(false);
  const [recentIds, setRecentIds] = useState<Set<string>>(new Set());

  // Refs for preventing race conditions with SSE / polling
  const activeSheetIdRef = useRef<string | null>(null);
  const sseConnectedRef = useRef(false);
  const pendingToggleIds = useRef<Set<string>>(new Set());
  const pendingDeleteIds = useRef<Set<string>>(new Set());
  const pendingBulkCheck = useRef<boolean | null>(null);
  const savingTitleRef = useRef(false);
  const savingAttendeeIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeSheetIdRef.current = activeSheetId;
  }, [activeSheetId]);

  const loadSheets = useCallback(async (selectId?: string) => {
    const res = await fetch('/api/sheets', { cache: 'no-store' });
    if (!res.ok) return;
    const list: SheetSummary[] = await res.json();
    setSheets(list);
    setActiveSheetId((prev) => {
      if (selectId && list.some((s) => s.id === selectId)) return selectId;
      if (prev && list.some((s) => s.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
  }, []);

  const loadActiveSheet = useCallback(async (sheetId: string) => {
    const [sheetRes, qrRes] = await Promise.all([
      fetch(`/api/sheets/${sheetId}`, { cache: 'no-store' }),
      fetch(`/api/sheets/${sheetId}/qr`, { cache: 'no-store' }),
    ]);

    if (activeSheetIdRef.current !== sheetId) return;

    if (sheetRes.ok) {
      const detail: SheetDetail = await sheetRes.json();
      if (activeSheetIdRef.current !== sheetId) return;
      setActiveSheet(detail);
      setTitleDraft(detail.title);
    }
    if (qrRes.ok) {
      const qData: QrData = await qrRes.json();
      if (activeSheetIdRef.current !== sheetId) return;
      if (qData?.qr) setQrData(qData);
    }
  }, []);

  useEffect(() => {
    loadSheets()
      .catch(() => toast.error('Failed to load attendance sheets.'))
      .finally(() => setLoading(false));
  }, [loadSheets]);

  useEffect(() => {
    if (!activeSheetId) return;
    setQrData(null);
    setEditingTitle(false);
    setEditingAttendeeId(null);
    setSearchQuery('');
    loadActiveSheet(activeSheetId);
  }, [activeSheetId, loadActiveSheet]);

  const mergeIncomingAttendees = useCallback(
    (
      sheetId: string,
      incomingStatus: string,
      incomingTitle: string,
      incomingAttendees: AttendeeItem[]
    ) => {
      if (activeSheetIdRef.current !== sheetId) return;

      setActiveSheet((prev) => {
        // Ignore snapshot if we haven't loaded this sheet yet or switched away
        if (!prev || prev.id !== sheetId) return prev;

        const filteredIncoming = incomingAttendees.filter(
          (a) => !pendingDeleteIds.current.has(a.id)
        );
        const prevMap = new Map(prev.attendees.map((a) => [a.id, a]));
        const newlyAdded = filteredIncoming.filter((a) => !prevMap.has(a.id));

        if (newlyAdded.length > 0) {
          const label =
            newlyAdded.length === 1
              ? `${newlyAdded[0].name} registered`
              : `${newlyAdded.length} new people registered`;
          toast.success(label);
          const ids = newlyAdded.map((a) => a.id);
          setRecentIds((old) => new Set([...Array.from(old), ...ids]));
          setTimeout(() => {
            setRecentIds((old) => {
              const next = new Set(old);
              ids.forEach((id) => next.delete(id));
              return next;
            });
          }, 2200);
        }

        const mergedAttendees = filteredIncoming.map((item) => {
          if (pendingBulkCheck.current !== null) {
            return { ...item, checked: pendingBulkCheck.current };
          }
          if (pendingToggleIds.current.has(item.id)) {
            const existing = prevMap.get(item.id);
            if (existing) return { ...item, checked: existing.checked };
          }
          return item;
        });

        const unchanged =
          prev.status === incomingStatus &&
          prev.title === incomingTitle &&
          prev.attendees.length === mergedAttendees.length &&
          prev.attendees.every(
            (a, idx) =>
              a.id === mergedAttendees[idx].id &&
              a.name === mergedAttendees[idx].name &&
              a.checked === mergedAttendees[idx].checked
          );

        if (unchanged) return prev;

        return {
          ...prev,
          status: incomingStatus,
          title: incomingTitle,
          attendees: mergedAttendees,
        };
      });
    },
    []
  );

  // Live SSE stream + fallback polling only when SSE is disconnected
  useEffect(() => {
    if (!activeSheetId) return;
    const sheetId = activeSheetId;

    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout>;
    let closed = false;

    function connect() {
      if (closed) return;
      es = new EventSource(`/api/sheets/${sheetId}/stream`);
      es.onopen = () => {
        sseConnectedRef.current = true;
      };
      es.onmessage = (event) => {
        sseConnectedRef.current = true;
        try {
          const data = JSON.parse(event.data);
          if (data && Array.isArray(data.attendees)) {
            mergeIncomingAttendees(sheetId, data.status, data.title, data.attendees);
          }
        } catch {}
      };
      es.onerror = () => {
        sseConnectedRef.current = false;
        es?.close();
        if (!closed) {
          retryTimer = setTimeout(connect, 3000);
        }
      };
    }

    connect();

    const fallbackPoll = setInterval(async () => {
      if (sseConnectedRef.current) return;
      try {
        const res = await fetch(`/api/sheets/${sheetId}`, { cache: 'no-store' });
        if (res.ok) {
          const detail: SheetDetail = await res.json();
          mergeIncomingAttendees(sheetId, detail.status, detail.title, detail.attendees);
        }
      } catch {}
    }, 3000);

    const onFocus = () => {
      if (activeSheetIdRef.current === sheetId) {
        fetch(`/api/sheets/${sheetId}`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((detail: SheetDetail | null) => {
            if (detail) {
              mergeIncomingAttendees(sheetId, detail.status, detail.title, detail.attendees);
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener('focus', onFocus);

    return () => {
      closed = true;
      sseConnectedRef.current = false;
      es?.close();
      clearTimeout(retryTimer);
      clearInterval(fallbackPoll);
      window.removeEventListener('focus', onFocus);
    };
  }, [activeSheetId, mergeIncomingAttendees]);

  // Refresh QR code until Cloudflare worldwide tunnel is ready
  useEffect(() => {
    if (!activeSheetId || qrData?.url?.includes('trycloudflare.com')) return;
    const sheetId = activeSheetId;
    let attempts = 0;
    const timer = setInterval(async () => {
      attempts++;
      if (attempts > 25) {
        clearInterval(timer);
        return;
      }
      try {
        const res = await fetch(`/api/sheets/${sheetId}/qr`, { cache: 'no-store' });
        if (res.ok && activeSheetIdRef.current === sheetId) {
          const qData: QrData = await res.json();
          if (qData?.qr) setQrData(qData);
          if (qData?.url?.includes('trycloudflare.com')) clearInterval(timer);
        }
      } catch {}
    }, 1500);
    return () => clearInterval(timer);
  }, [activeSheetId, qrData?.url]);

  async function handleCreateSheet() {
    const today = new Date().toLocaleDateString('en-GB');
    const title = `Attendance — ${today} (${sheets.length + 1})`;
    const res = await fetch('/api/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    if (res.ok) {
      const created: SheetSummary = await res.json();
      toast.success('New attendance sheet created');
      await loadSheets(created.id);
    } else {
      toast.error('Could not create sheet.');
    }
  }

  async function handleDeleteSheet() {
    if (!activeSheet) return;
    const msg =
      sheets.length <= 1
        ? `Clear "${activeSheet.title}" and start a fresh empty sheet?`
        : `Delete "${activeSheet.title}" and all ${activeSheet.attendees.length} entries?`;
    if (!confirm(msg)) return;

    const res = await fetch(`/api/sheets/${activeSheet.id}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success('Sheet removed');
      setActiveSheet(null);
      setActiveSheetId(null);
      await loadSheets();
    } else {
      toast.error('Failed to delete sheet.');
    }
  }

  async function handleSaveTitle(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeSheet || savingTitleRef.current) return;
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === activeSheet.title) {
      setTitleDraft(activeSheet.title);
      setEditingTitle(false);
      return;
    }

    savingTitleRef.current = true;
    try {
      const res = await fetch(`/api/sheets/${activeSheet.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      });
      if (res.ok) {
        setActiveSheet((prev) => (prev ? { ...prev, title: trimmed } : prev));
        setSheets((prev) =>
          prev.map((s) => (s.id === activeSheet.id ? { ...s, title: trimmed } : s))
        );
        toast.success('Sheet title updated');
      } else {
        toast.error('Failed to rename sheet.');
        setTitleDraft(activeSheet.title);
      }
    } finally {
      savingTitleRef.current = false;
      setEditingTitle(false);
    }
  }

  async function handleToggleStatus() {
    if (!activeSheet) return;
    const nextStatus = activeSheet.status === 'open' ? 'closed' : 'open';
    const res = await fetch(`/api/sheets/${activeSheet.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setActiveSheet((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      toast.success(
        nextStatus === 'open' ? 'QR registration reopened' : 'QR registration closed'
      );
    } else {
      toast.error('Failed to update registration status.');
    }
  }

  async function handleToggleAttendee(attendee: AttendeeItem) {
    const nextChecked = !attendee.checked;
    pendingToggleIds.current.add(attendee.id);

    setActiveSheet((prev) =>
      prev
        ? {
            ...prev,
            attendees: prev.attendees.map((a) =>
              a.id === attendee.id ? { ...a, checked: nextChecked } : a
            ),
          }
        : prev
    );

    try {
      const res = await fetch(`/api/attendees/${attendee.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checked: nextChecked }),
      });
      if (!res.ok) {
        throw new Error('Update failed');
      }
    } catch {
      toast.error('Failed to update checkbox');
      setActiveSheet((prev) =>
        prev
          ? {
              ...prev,
              attendees: prev.attendees.map((a) =>
                a.id === attendee.id ? { ...a, checked: attendee.checked } : a
              ),
            }
          : prev
      );
    } finally {
      pendingToggleIds.current.delete(attendee.id);
    }
  }

  async function handleToggleAll(checked: boolean) {
    if (!activeSheet || activeSheet.attendees.length === 0) return;

    pendingBulkCheck.current = checked;
    setActiveSheet((prev) =>
      prev
        ? {
            ...prev,
            attendees: prev.attendees.map((a) => ({ ...a, checked })),
          }
        : prev
    );

    try {
      const res = await fetch(`/api/sheets/${activeSheet.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkAll: checked }),
      });
      if (!res.ok) {
        toast.error('Failed to update checkboxes');
        loadActiveSheet(activeSheet.id);
      }
    } finally {
      pendingBulkCheck.current = null;
    }
  }

  async function handleSaveAttendeeName(attendee: AttendeeItem, e?: React.FormEvent) {
    e?.preventDefault();
    if (savingAttendeeIdRef.current === attendee.id) return;
    const cleaned = attendeeNameDraft.trim().replace(/\s+/g, ' ');
    if (!cleaned || cleaned === attendee.name) {
      setEditingAttendeeId(null);
      return;
    }

    savingAttendeeIdRef.current = attendee.id;
    try {
      const res = await fetch(`/api/attendees/${attendee.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleaned }),
      });
      if (res.ok) {
        const updated: AttendeeItem = await res.json();
        setActiveSheet((prev) =>
          prev
            ? {
                ...prev,
                attendees: prev.attendees.map((a) => (a.id === attendee.id ? updated : a)),
              }
            : prev
        );
        toast.success('Name updated');
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Could not update name');
      }
    } finally {
      savingAttendeeIdRef.current = null;
      setEditingAttendeeId(null);
    }
  }

  async function handleDeleteAttendee(attendee: AttendeeItem) {
    pendingDeleteIds.current.add(attendee.id);
    setActiveSheet((prev) =>
      prev
        ? {
            ...prev,
            attendees: prev.attendees.filter((a) => a.id !== attendee.id),
          }
        : prev
    );

    try {
      const res = await fetch(`/api/attendees/${attendee.id}`, { method: 'DELETE' });
      if (!res.ok) {
        toast.error('Failed to remove name');
        if (activeSheetId) loadActiveSheet(activeSheetId);
      }
    } finally {
      pendingDeleteIds.current.delete(attendee.id);
    }
  }

  async function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSheet) return;
    const cleaned = manualName.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;

    setAddingManual(true);
    try {
      const res = await fetch(`/api/sheets/${activeSheet.id}/attendees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleaned }),
      });
      if (res.ok) {
        const created: AttendeeItem = await res.json();
        setManualName('');
        setActiveSheet((prev) =>
          prev
            ? {
                ...prev,
                attendees: prev.attendees.some((a) => a.id === created.id)
                  ? prev.attendees
                  : [...prev.attendees, created],
              }
            : prev
        );
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Could not add name');
      }
    } finally {
      setAddingManual(false);
    }
  }

  async function handleCopyLink() {
    if (!qrData?.url) return;
    const ok = await copyToClipboard(qrData.url);
    if (ok) {
      setCopiedLink(true);
      toast.success('Scan link copied');
      setTimeout(() => setCopiedLink(false), 2000);
    } else {
      toast.error('Could not copy link automatically.');
    }
  }

  async function downloadExcelFromApi(url: string, fallbackFilename: string) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || 'Failed to export Excel file.');
    }

    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || fallbackFilename;

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

    toast.success(`Exported ${filename}`);
  }

  async function handleExportSheet() {
    if (!activeSheet || exportingSheet) return;
    setExportingSheet(true);
    try {
      await downloadExcelFromApi(`/api/sheets/${activeSheet.id}/export`, 'attendance.xlsx');
    } catch (err) {
      toast.error((err as Error).message || 'Could not export Excel file.');
    } finally {
      setExportingSheet(false);
    }
  }

  async function handleExportAll() {
    if (exportingAll) return;
    setExportingAll(true);
    try {
      await downloadExcelFromApi('/api/sheets/export', 'attendly-all-sheets.xlsx');
    } catch (err) {
      toast.error((err as Error).message || 'Could not export all sheets.');
    } finally {
      setExportingAll(false);
    }
  }

  const attendees = useMemo(() => activeSheet?.attendees ?? [], [activeSheet?.attendees]);
  const indexedAttendees = useMemo(
    () => attendees.map((person, index) => ({ person, rowNumber: index + 1 })),
    [attendees]
  );
  const visibleAttendees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return indexedAttendees;
    return indexedAttendees.filter(({ person }) => person.name.toLowerCase().includes(q));
  }, [indexedAttendees, searchQuery]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-accent" />
      </div>
    );
  }

  const checkedCount = attendees.filter((a) => a.checked).length;
  const allChecked = attendees.length > 0 && checkedCount === attendees.length;
  const isOpen = activeSheet?.status === 'open';

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* ── Top Bar ──────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-20 h-14 border-b border-border bg-card/90 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Logo size="sm" href="/" />

          <div className="h-5 w-px bg-border hidden sm:block" />

          {sheets.length > 1 && (
            <select
              aria-label="Select attendance sheet"
              value={activeSheetId || ''}
              onChange={(e) => setActiveSheetId(e.target.value)}
              className="hidden sm:block h-8 max-w-[220px] rounded-input border border-border bg-background px-2.5 py-0 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent/30"
            >
              {sheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          <Button variant="outline" size="sm" onClick={handleCreateSheet} title="New Sheet">
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Sheet</span>
          </Button>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <NetworkStatusPill scanUrl={qrData?.url} />
          <ThemeToggle />
        </div>
      </header>

      {/* ── Main Content ─────────────────────────────────────────────── */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {sheets.length > 1 && (
          <div className="sm:hidden">
            <select
              aria-label="Select attendance sheet on mobile"
              value={activeSheetId || ''}
              onChange={(e) => setActiveSheetId(e.target.value)}
              className="h-9 w-full rounded-input border border-border bg-card px-3 py-0 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent/30"
            >
              {sheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {activeSheet && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2.5">
                <LiveBadge isOpen={isOpen} />
                <span className="text-xs font-mono text-muted-foreground tabular-nums">
                  {attendees.length} {attendees.length === 1 ? 'name' : 'names'} · {checkedCount}{' '}
                  checked
                </span>
              </div>

              {editingTitle ? (
                <form onSubmit={handleSaveTitle} className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="text"
                    autoFocus
                    maxLength={120}
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setTitleDraft(activeSheet.title);
                        setEditingTitle(false);
                      }
                    }}
                    onBlur={() => handleSaveTitle()}
                    className="h-9 w-full max-w-md px-2.5 rounded-input border border-accent bg-card font-serif text-xl font-semibold text-foreground focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Save sheet title"
                    className="p-2 rounded-input bg-accent text-white hover:bg-accent/90"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel rename"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setTitleDraft(activeSheet.title);
                      setEditingTitle(false);
                    }}
                    className="p-2 rounded-input border border-border bg-card text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 group">
                  <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-foreground truncate">
                    {activeSheet.title}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(true)}
                    className="p-1.5 rounded-input text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                    title="Rename sheet"
                    aria-label="Rename sheet"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={isOpen ? 'outline' : 'accent'}
                size="sm"
                onClick={handleToggleStatus}
                className={isOpen ? 'text-danger border-danger/30 hover:bg-danger-soft' : ''}
              >
                {isOpen ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                <span>{isOpen ? 'Close QR' : 'Reopen QR'}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleDeleteSheet}
                title="Delete or clear sheet"
              >
                <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                <span>{sheets.length <= 1 ? 'Clear' : 'Delete'}</span>
              </Button>

              <Button
                size="sm"
                loading={exportingSheet}
                onClick={handleExportSheet}
                className="shadow-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Excel (.xlsx)</span>
              </Button>

              {sheets.length > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  loading={exportingAll}
                  onClick={handleExportAll}
                  title="Export all attendance sheets into one Excel workbook"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Export All (.xlsx)</span>
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Two-column workspace: Excel Sheet (left) + QR Code (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* ── Excel-Style Attendance Sheet ─────────────────────────── */}
          <Card className="lg:col-span-2 overflow-hidden">
            {/* Toolbar */}
            <div className="p-3.5 sm:p-4 border-b border-border bg-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground shrink-0">
                  <FileSpreadsheet className="w-4 h-4 text-success" />
                  <span>Attendance Sheet</span>
                </div>

                {attendees.length > 0 && (
                  <div className="relative flex-1 sm:w-44">
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter names…"
                      aria-label="Filter names"
                      className="h-8 w-full rounded-input border border-input bg-card pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear filter"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <form onSubmit={handleAddManual} className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  type="text"
                  maxLength={120}
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Add name manually…"
                  className="h-8 flex-1 sm:w-48 rounded-input border border-input bg-card px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  loading={addingManual}
                  disabled={!manualName.trim()}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </Button>
              </form>
            </div>

            {/* Spreadsheet Grid */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-muted/60 border-b border-border text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    <th className="w-12 py-2.5 px-3 text-center border-r border-border font-medium">
                      #
                    </th>
                    <th className="py-2.5 px-4 text-left border-r border-border font-medium">
                      A — Name
                    </th>
                    <th className="w-32 py-2.5 px-3 text-center border-r border-border font-medium">
                      <label className="inline-flex items-center justify-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={allChecked}
                          disabled={attendees.length === 0}
                          onChange={(e) => handleToggleAll(e.target.checked)}
                          aria-label="Toggle all checkboxes"
                          className="h-4 w-4 rounded border-border accent-emerald-600 cursor-pointer"
                        />
                        <span>B — Checked</span>
                      </label>
                    </th>
                    <th className="w-28 py-2.5 px-3 text-left border-r border-border font-medium hidden sm:table-cell">
                      C — Time
                    </th>
                    <th className="w-20 py-2.5 px-2 text-center font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {attendees.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-16 px-6 text-center">
                        <div className="max-w-xs mx-auto space-y-2">
                          <QrCode className="w-8 h-8 text-muted-foreground/60 mx-auto" />
                          <p className="text-sm font-medium text-foreground">
                            Waiting for people to scan
                          </p>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            When someone scans the QR code and writes their name, it will appear right here with a checkable box.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : visibleAttendees.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 px-6 text-center text-xs text-muted-foreground">
                        No names match &ldquo;{searchQuery}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    visibleAttendees.map(({ person, rowNumber }) => {
                      const isRecent = recentIds.has(person.id);
                      const isEditingRow = editingAttendeeId === person.id;
                      return (
                        <tr
                          key={person.id}
                          className={`border-b border-border last:border-b-0 transition-colors ${
                            isRecent
                              ? 'bg-emerald-500/15'
                              : person.checked
                              ? 'bg-emerald-500/[0.04] hover:bg-muted/40'
                              : 'hover:bg-muted/40'
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center text-xs font-mono text-muted-foreground border-r border-border tabular-nums">
                            {rowNumber}
                          </td>
                          <td className="py-2 px-4 border-r border-border font-medium text-foreground">
                            {isEditingRow ? (
                              <form
                                onSubmit={(e) => handleSaveAttendeeName(person, e)}
                                className="flex items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  maxLength={120}
                                  value={attendeeNameDraft}
                                  onChange={(e) => setAttendeeNameDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') setEditingAttendeeId(null);
                                  }}
                                  onBlur={() => handleSaveAttendeeName(person)}
                                  className="h-7 w-full rounded-input border border-accent bg-card px-2 text-sm text-foreground focus:outline-none"
                                />
                              </form>
                            ) : (
                              person.name
                            )}
                          </td>
                          <td
                            onClick={() => handleToggleAttendee(person)}
                            className="py-2.5 px-3 text-center border-r border-border cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={person.checked}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => handleToggleAttendee(person)}
                              aria-label={`Check ${person.name}`}
                              className="w-[18px] h-[18px] rounded border-input accent-emerald-600 cursor-pointer align-middle"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-xs font-mono text-muted-foreground border-r border-border tabular-nums hidden sm:table-cell">
                            {formatTime(person.createdAt)}
                          </td>
                          <td className="py-2 px-2 text-center">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAttendeeId(person.id);
                                  setAttendeeNameDraft(person.name);
                                }}
                                aria-label={`Edit ${person.name}`}
                                title="Edit name"
                                className="p-1.5 rounded-input text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAttendee(person)}
                                aria-label={`Remove ${person.name}`}
                                title="Remove row"
                                className="p-1.5 rounded-input text-muted-foreground hover:text-danger hover:bg-danger-soft transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* ── QR Code Card ─────────────────────────────────────────── */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-accent" />
                <h2 className="font-serif text-base font-semibold text-foreground">
                  Scan to Register
                </h2>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">Name only</span>
            </div>

            <div className="bg-white rounded-card p-4 border border-border flex items-center justify-center aspect-square max-w-[280px] mx-auto">
              {qrData?.qr ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrData.qr}
                  alt="Attendance QR Code"
                  className={`w-full h-full object-contain transition-opacity ${
                    !isOpen ? 'opacity-25' : 'opacity-100'
                  }`}
                  style={{ imageRendering: 'pixelated' }}
                />
              ) : (
                <Loader2 className="w-6 h-6 animate-spin text-accent" />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="accent"
                size="sm"
                onClick={() => setProjectionOpen(true)}
                disabled={!qrData?.qr}
                className="w-full"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyLink}
                disabled={!qrData?.url}
                className="w-full"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-success" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
              </Button>
            </div>

            {qrData?.url && (
              <div className="pt-2 border-t border-border space-y-1">
                <p
                  className="text-[11px] font-mono text-muted-foreground truncate"
                  title={qrData.url}
                >
                  {qrData.url}
                </p>
                <p className="text-[10px] font-mono text-muted-foreground">
                  {qrData.isWorldwide
                    ? '🌍 Works on any Wi-Fi & 4G/5G mobile data'
                    : '📶 Local network link active'}
                </p>
              </div>
            )}
          </Card>
        </div>
      </main>

      {/* Fullscreen QR Modal */}
      {activeSheet && (
        <QRProjectionModal
          open={projectionOpen}
          onClose={() => setProjectionOpen(false)}
          qrDataUrl={qrData?.qr || ''}
          publicUrl={qrData?.url || ''}
          title={activeSheet.title}
          count={attendees.length}
          isOpen={isOpen}
          recentNames={[...attendees].reverse().slice(0, 5).map((a) => a.name)}
        />
      )}
    </div>
  );
}
