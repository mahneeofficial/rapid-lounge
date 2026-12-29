import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../supabaseClient';

interface WaiterCallQueueProps {
  username: string;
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

export const WaiterCallQueue: React.FC<WaiterCallQueueProps> = ({ username, onSoundAlert }) => {
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [lastSeenId, setLastSeenId] = useState<number | null>(null);

  const loadCalls = useCallback(async () => {
    if (document.hidden) return;
    const { data, error } = await supabase
      .from('staff_issues')
      .select('id, staff_name, message, status, created_at')
      .eq('category', 'Call Waiter')
      .ilike('status', 'Open%')
      .order('id', { ascending: false })
      .limit(15);

    if (error || !Array.isArray(data)) return;
    const rows = data as CallRow[];

    if (rows.length > 0) {
      const newestId = rows[0].id;
      if (lastSeenId !== null && newestId > lastSeenId && onSoundAlert) {
        onSoundAlert();
      }
      setLastSeenId(newestId);
    }
    setCalls(rows);
  }, [lastSeenId, onSoundAlert]);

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
    setBusyId(row.id);
    const { error } = await supabase
      .from('staff_issues')
      .update({ status: `Resolved (Claimed by ${username})` })
      .eq('id', row.id);
    setBusyId(null);
    if (!error) {
      setCalls((prev) => prev.filter((c) => c.id !== row.id));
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
          First free waiter claims
        </span>
      </div>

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