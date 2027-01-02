import React, { useState, useEffect, useCallback } from 'react';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

interface GateReservation {
  id: number;
  ticket_code: string;
  customer_name: string;
  phone?: string;
  date?: string;
  time?: string;
  guests?: string;
  unit_booked?: string;
  total_amount?: number;
  payment_status?: string;
  status?: string;
}

interface GateGuestListProps {
  staffName: string;
  sessionToken: string;
  onAuthExpired?: () => void;
}

export const GateGuestList: React.FC<GateGuestListProps> = ({ sessionToken, onAuthExpired }) => {
  const [rows, setRows] = useState<GateReservation[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'pending' | 'checked' | 'all'>('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/staff/reservations`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.data)) {
        setRows(data.data as GateReservation[]);
      }
    } catch {
      setNotice('Could not reach server to load guest list.');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onAuthExpired]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleCheckIn = async (r: GateReservation, mode: 'checkin' | 'sms' | 'cash') => {
    setBusyId(r.id);
    setNotice(null);

    const apiMode = mode === 'sms' ? 'sms_verified' : mode === 'cash' ? 'cash_door' : 'checkin';
    try {
      const res = await fetch(`${API_BASE_URL}/api/staff/reservations/${encodeURIComponent(r.id)}/checkin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ mode: apiMode }),
      });
      setBusyId(null);

      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(`Error checking in ${r.customer_name}: ${data?.error || 'Request failed.'}`);
        return;
      }

      setNotice(`✅ Checked in ${r.customer_name} (${r.ticket_code}) — issue wristband.`);
      setRows((prev) =>
        prev.map((item) =>
          item.id === r.id
            ? { ...item, status: 'Checked-In', payment_status: data.payment_status || item.payment_status }
            : item
        )
      );
    } catch {
      setBusyId(null);
      setNotice(`Network error checking in ${r.customer_name}.`);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    const isChecked = r.status === 'Checked-In';
    if (filter === 'pending' && isChecked) return false;
    if (filter === 'checked' && !isChecked) return false;
    if (!q) return true;
    return (
      String(r.customer_name || '').toLowerCase().includes(q) ||
      String(r.phone || '').toLowerCase().includes(q) ||
      String(r.ticket_code || '').toLowerCase().includes(q) ||
      String(r.unit_booked || '').toLowerCase().includes(q)
    );
  });

  const pendingCount = rows.filter((r) => r.status !== 'Checked-In').length;
  const checkedCount = rows.filter((r) => r.status === 'Checked-In').length;

  return (
    <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          🚪 Gate Guest List ({filtered.length})
        </h4>
        <div className="flex items-center gap-1.5">
          {[
            { id: 'pending', label: `Waiting (${pendingCount})` },
            { id: 'checked', label: `In (${checkedCount})` },
            { id: 'all', label: `All (${rows.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as 'pending' | 'checked' | 'all')}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${
                filter === tab.id
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={fetchList}
            className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white"
          >
            ↻
          </button>
        </div>
      </div>

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search guest name, phone, code, or event..."
        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
      />

      {notice && (
        <div className="p-2.5 rounded-xl text-[11px] font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
          {notice}
        </div>
      )}

      {loading ? (
        <p className="text-[11px] font-mono text-zinc-500 text-center py-4">Loading guest list...</p>
      ) : filtered.length === 0 ? (
        <p className="text-[11px] font-mono text-zinc-500 text-center py-4">No matching guests found.</p>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {filtered.map((r) => {
            const isChecked = r.status === 'Checked-In';
            const needsSms =
              !isChecked &&
              (String(r.status || '').toLowerCase().includes('pending') ||
                String(r.payment_status || '').toLowerCase().includes('manual till'));

            return (
              <div
                key={r.id}
                className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white truncate">{r.customer_name}</span>
                    <span className="font-mono text-[10px] text-amber-400">{r.ticket_code}</span>
                    {isChecked ? (
                      <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        CHECKED-IN
                      </span>
                    ) : needsSms ? (
                      <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                        CHECK SMS
                      </span>
                    ) : (
                      <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">
                        READY
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-zinc-400 truncate">
                    {r.phone || 'No phone'} • {r.unit_booked || 'Booking'} •{' '}
                    {Number(r.total_amount || 0) > 0
                      ? `KES ${Number(r.total_amount).toLocaleString()}`
                      : 'FREE'}
                  </p>
                  {r.payment_status && (
                    <p className="text-[10px] font-mono text-zinc-500 truncate">{r.payment_status}</p>
                  )}
                </div>

                {!isChecked && (
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {needsSms ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleCheckIn(r, 'sms')}
                          className="px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black"
                        >
                          ✅ SMS OK
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleCheckIn(r, 'cash')}
                          className="px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black"
                        >
                          💵 Cash Door
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => handleCheckIn(r, 'checkin')}
                        className="px-3 py-1.5 rounded-lg text-[10px] font-extrabold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black"
                      >
                        Check In
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};