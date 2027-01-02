import React, { useEffect, useState, useCallback } from 'react';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

interface WaiterCallQueueProps {
  username: string;
  sessionToken?: string;
  onAuthExpired?: () => void;
  onSoundAlert?: () => void;
}

interface CallRow {
  id: number;
  staff_name: string;
  message: string;
  status: string;
  created_at?: string;
}

const getMinutesAgo = (iso?: string): number => {
  if (!iso) return 0;
  const ms = Date.now() - new Date(iso).getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60000) : 0;
};

export const WaiterCallQueue: React.FC<WaiterCallQueueProps> = ({
  username,
  sessionToken,
  onAuthExpired,
  onSoundAlert,
}) => {
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [lastSeenId, setLastSeenId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCalls = useCallback(async () => {
    if (document.hidden || !sessionToken) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/staff/calls`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      if (!res.ok) return;
      const json = await res.json().catch(() => ({}));
      const rows = Array.isArray(json?.data) ? (json.data as CallRow[]) : [];

      if (rows.length > 0) {
        const newestId = rows[0].id;
        if (lastSeenId !== null && newestId > lastSeenId && onSoundAlert) {
          onSoundAlert();
        }
        setLastSeenId(newestId);
      }
      setCalls(rows);
      setErrorMsg(null);
    } catch {
      // Keep last known queue during brief Wi-Fi drops
    }
  }, [lastSeenId, onAuthExpired, onSoundAlert, sessionToken]);

  useEffect(() => {
    loadCalls();
    const timer = window.setInterval(loadCalls, 4000);
    const onVisibility = () => {
      if (!document.hidden) loadCalls();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadCalls]);

  const handleClaimCall = async (row: CallRow) => {
    if (!sessionToken) return;
    setBusyId(row.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/staff/calls/${encodeURIComponent(row.id)}/claim`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || 'Could not claim this table call.');
        return;
      }
      setCalls((prev) => prev.filter((c) => c.id !== row.id));
    } catch {
      setErrorMsg('Network error claiming call. Please retry.');
    } finally {
      setBusyId(null);
    }
  };

  if (calls.length === 0) return null;

  return (
    <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
          Live Table Calls ({calls.length})
        </h4>
        <span className="text-[10px] font-mono text-zinc-400">
          Claiming as {username}
        </span>
      </div>

      {errorMsg && (
        <p className="text-[11px] font-bold text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-1.5">
          {errorMsg}
        </p>
      )}

      <div className="space-y-2">
        {calls.map((call) => {
          const mins = getMinutesAgo(call.created_at);
          return (
            <div
              key={call.id}
              className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-white">{call.staff_name}</p>
                <p className="text-[11px] text-zinc-300">{call.message}</p>
                {mins > 0 && (
                  <p className={`text-[10px] font-mono ${mins >= 5 ? 'text-red-400 font-bold' : 'text-zinc-500'}`}>
                    Waiting {mins} min{mins === 1 ? '' : 's'}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={busyId === call.id}
                onClick={() => handleClaimCall(call)}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-extrabold text-[11px] shrink-0 transition"
              >
                {busyId === call.id ? 'Claiming...' : "I'm On My Way"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};