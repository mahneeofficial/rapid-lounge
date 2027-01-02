import React, { useEffect, useMemo, useState } from 'react';
import { adminUpdate } from '../../../utils/adminApi';

interface ReservationsOpsSectionProps {
  todayStr: string;
  reservations: any[];
  onRefresh: () => void;
  onNotice: (msg: string) => void;
}

const GRACE_MINUTES = 30;

const formatEatTimestamp = (iso?: string): string => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-KE', {
      timeZone: 'Africa/Nairobi',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const getGraceBadge = (
  row: any,
  nowMs: number
): { label: string; overdue: boolean } | null => {
  const refIso = row?.created_at;
  if (!refIso) return null;
  const createdMs = new Date(refIso).getTime();
  if (!Number.isFinite(createdMs)) return null;
  const deadlineMs = createdMs + GRACE_MINUTES * 60 * 1000;
  const diffMin = Math.ceil((deadlineMs - nowMs) / 60000);
  if (diffMin > 0) {
    return { label: `Grace: ${diffMin}m left`, overdue: false };
  }
  return { label: `Overdue +${Math.abs(diffMin)}m`, overdue: true };
};

export const ReservationsOpsSection: React.FC<ReservationsOpsSectionProps> = ({
  todayStr,
  reservations,
  onRefresh,
  onNotice,
}) => {
  const [filter, setFilter] = useState<'today' | 'pending' | 'all'>('today');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      const status = String(r.status || '').toLowerCase();
      const dateStr = String(r.date || '');
      if (filter === 'today' && dateStr !== todayStr) return false;
      if (
        filter === 'pending' &&
        (status.includes('arrived') || status.includes('cancel') || status.includes('no-show'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.customer_name || '').toLowerCase().includes(q) ||
        String(r.phone || '').toLowerCase().includes(q) ||
        String(r.ticket_code || '').toLowerCase().includes(q) ||
        String(r.unit_booked || '').toLowerCase().includes(q)
      );
    });
  }, [reservations, filter, search, todayStr]);

  const updateStatus = async (row: any, nextStatus: string, label: string) => {
    if (nextStatus.toLowerCase().includes('no-show')) {
      const ok = window.confirm(
        `Release ${row.unit_booked || 'this unit'} for ${row.customer_name || 'Guest'} (${row.ticket_code || 'No code'})?`
      );
      if (!ok) return;
    }

    setBusyId(row.id);
    try {
      await adminUpdate('reservations', row.id, { status: nextStatus });
      onNotice(`${row.unit_booked || 'Booking'} (${row.customer_name}) → ${label}.`);
      onRefresh();
    } catch (err: any) {
      onNotice(`Could not update ${row.ticket_code || row.customer_name}: ${err?.message || 'Server error.'}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-white">Arrivals &amp; No-Show Release</h4>
          <p className="text-[11px] text-zinc-400">
            Mark guests as arrived at check-in or release late/no-show tables after the 30-minute grace period.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'today', label: 'Today' },
            { id: 'pending', label: 'Awaiting Arrival' },
            { id: 'all', label: 'All' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as 'today' | 'pending' | 'all')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                filter === tab.id
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search name, phone, pass code, or unit..."
        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
      />

      {filtered.length === 0 ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-8">
          No reservations match this filter.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {filtered.map((r) => {
            const status = String(r.status || 'Confirmed');
            const lower = status.toLowerCase();
            const isArrived = lower.includes('arrived') || lower.includes('checked in');
            const isReleased = lower.includes('no-show') || lower.includes('cancel') || lower.includes('released');
            const isBusy = busyId === r.id;
            const bookedAt = formatEatTimestamp(r.created_at);
            const grace = !isArrived && !isReleased ? getGraceBadge(r, nowMs) : null;

            return (
              <div
                key={r.id}
                className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white">{r.customer_name || 'Guest'}</span>
                    <span className="font-mono text-[10px] text-amber-400">{r.ticket_code}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                        isArrived
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : isReleased
                          ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      {status}
                    </span>
                    {grace && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold border ${
                          grace.overdue
                            ? 'bg-red-500/20 text-red-300 border-red-500/40'
                            : 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                        }`}
                      >
                        {grace.label}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 font-mono">
                    {r.unit_booked || 'VIP Unit'} • {r.date || '—'} {r.time ? `• ${r.time}` : ''} • KES{' '}
                    {Number(r.total_amount || 0).toLocaleString()}
                  </p>
                  <p className="text-[10px] text-zinc-500 font-mono">
                    {r.phone || 'No phone'} • {r.payment_status || 'Unverified'}
                    {bookedAt ? ` • Booked ${bookedAt} EAT` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy || isArrived}
                    onClick={() => updateStatus(r, 'Arrived', 'Marked Arrived')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black font-bold text-[11px] transition"
                  >
                    ✓ Mark Arrived
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || isReleased}
                    onClick={() => updateStatus(r, 'No-Show (Released)', 'Table Released')}
                    className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 disabled:opacity-40 text-red-300 font-bold text-[11px] transition"
                  >
                    Release Table
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};