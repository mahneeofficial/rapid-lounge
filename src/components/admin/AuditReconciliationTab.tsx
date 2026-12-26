import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../supabaseClient';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

interface WaiterShiftSummary {
  id: number;
  name: string;
  badge: string;
  claimedCount: number;
  deliveredCount: number;
  totalSettlements: number;
}

interface AuditLogEntry {
  event: string;
  name?: string;
  role?: string;
  id?: string | number;
  orderId?: string | number;
  reason?: string;
  ticketCode?: string;
  total?: number;
  timestamp: string;
}

export const AuditReconciliationTab: React.FC = () => {
  const [view, setView] = useState<'shifts' | 'logs'>('shifts');
  const [shiftSummaries, setShiftSummaries] = useState<WaiterShiftSummary[]>([]);
  const [closedIds, setClosedIds] = useState<number[]>([]);
  const [notice, setNotice] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [logSearch, setLogSearch] = useState('');

  const calculateLiveShifts = useCallback(async () => {
    setLoading(true);
    const [waiterRes, orderRes] = await Promise.all([
      supabase.from('waiters').select('id, name, badge'),
      supabase.from('orders').select('claimed_by, status, total_amount'),
    ]);

    const waiters = waiterRes.data || [];
    const orders = orderRes.data || [];

    const summaries: WaiterShiftSummary[] = waiters.map((w) => {
      const waiterOrders = orders.filter((o) => o.claimed_by === w.name);
      const deliveredOrders = waiterOrders.filter((o) => o.status === 'Delivered & Completed');
      const totalAmount = deliveredOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

      return {
        id: w.id,
        name: w.name,
        badge: w.badge,
        claimedCount: waiterOrders.length,
        deliveredCount: deliveredOrders.length,
        totalSettlements: totalAmount,
      };
    });

    setShiftSummaries(summaries);
    setLoading(false);
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError('');
    try {
      const res = await fetch(`${API_BASE}/api/audit-logs`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Could not load audit logs.');
      setLogs(Array.isArray(json.logs) ? json.logs : []);
    } catch (err: any) {
      setLogsError(err?.message || 'Audit log endpoint unavailable.');
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    calculateLiveShifts();
  }, [calculateLiveShifts]);

  useEffect(() => {
    if (view === 'logs') fetchAuditLogs();
  }, [view, fetchAuditLogs]);

  const handleCloseShift = async (shift: WaiterShiftSummary) => {
    const today = new Date().toISOString().slice(0, 10);
    await supabase
      .from('shift_checklists')
      .insert([
        {
          shift_date: today,
          staff_name: shift.name,
          notes: `Shift audited & closed. Orders: ${shift.deliveredCount}/${shift.claimedCount}, Total: KES ${shift.totalSettlements}`,
          completed: true,
        },
      ])
      .then(() => {}, () => {});

    setClosedIds((prev) => (prev.includes(shift.id) ? prev : [...prev, shift.id]));
    setNotice(
      `Shift closed for ${shift.name} — KES ${shift.totalSettlements.toLocaleString()} reconciled (${shift.deliveredCount} delivered orders).`
    );
    setTimeout(() => setNotice(''), 5000);
  };

  const filteredLogs = logs.filter((entry) => {
    if (!logSearch.trim()) return true;
    const q = logSearch.trim().toLowerCase();
    return (
      String(entry.event || '').toLowerCase().includes(q) ||
      String(entry.name || '').toLowerCase().includes(q) ||
      String(entry.reason || '').toLowerCase().includes(q) ||
      String(entry.ticketCode || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            📑 SHIFT CLOSING &amp; SYSTEM AUDIT LOGS
          </h4>
          <p className="text-xs text-zinc-400">
            Reconcile waiter shift totals or inspect the searchable admin security &amp; action trail.
          </p>
        </div>

        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setView('shifts')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              view === 'shifts'
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            Shift Closing
          </button>
          <button
            type="button"
            onClick={() => setView('logs')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              view === 'logs'
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            Audit Logs
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-xs font-semibold px-4 py-3 rounded-xl">
          ✓ {notice}
        </div>
      )}

      {view === 'shifts' ? (
        loading ? (
          <p className="text-xs text-zinc-500 text-center py-8 font-mono">
            Calculating live shift reconciliations...
          </p>
        ) : shiftSummaries.length === 0 ? (
          <div className="p-8 bg-zinc-950 border border-zinc-900 rounded-2xl text-center text-xs text-zinc-500">
            No waiter shifts recorded yet. Create staff accounts in Staff Roster to begin tracking shifts.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {shiftSummaries.map((shift) => {
              const isClosed = closedIds.includes(shift.id);
              return (
                <div
                  key={shift.id}
                  className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4"
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <h5 className="text-sm font-bold text-white">{shift.name}</h5>
                      <p className="text-[10px] text-amber-400 font-mono">{shift.badge}</p>
                    </div>
                    <span
                      className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border ${
                        isClosed
                          ? 'bg-zinc-800 text-zinc-300 border-zinc-700'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      {isClosed ? 'CLOSED' : 'ACTIVE SHIFT'}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs text-zinc-300 pt-2 border-t border-zinc-900 font-mono">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Orders Claimed:</span>
                      <span className="font-bold">{shift.claimedCount}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Delivered &amp; Verified:</span>
                      <span className="font-bold text-emerald-400">{shift.deliveredCount}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-zinc-900">
                      <span className="text-zinc-400 font-bold">Total Till Settlement:</span>
                      <span className="font-black text-amber-400 text-sm">
                        KES {shift.totalSettlements.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isClosed}
                    onClick={() => handleCloseShift(shift)}
                    className={`w-full font-bold py-2.5 rounded-xl text-xs transition ${
                      isClosed
                        ? 'bg-zinc-900 text-zinc-500 border border-zinc-800 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-600 text-black'
                    }`}
                  >
                    {isClosed ? '✓ Shift Reconciled' : '🔒 Audit & Close Shift'}
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Search event, staff name, ticket code, or reason..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={fetchAuditLogs}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-200"
            >
              ↻ Refresh
            </button>
          </div>

          {logsLoading ? (
            <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading audit trail...</p>
          ) : logsError ? (
            <p className="text-xs text-red-400 font-mono text-center py-6">{logsError}</p>
          ) : filteredLogs.length === 0 ? (
            <p className="text-xs text-zinc-500 font-mono text-center py-6">
              No audit log entries match your search.
            </p>
          ) : (
            <div className="divide-y divide-zinc-900 max-h-[420px] overflow-y-auto">
              {filteredLogs.map((entry, idx) => (
                <div
                  key={`${entry.timestamp}-${idx}`}
                  className="py-3 flex flex-col sm:flex-row justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-amber-400">{entry.event}</span>
                      {entry.name && <span className="text-white font-semibold">by {entry.name}</span>}
                      {entry.role && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 uppercase font-mono">
                          {entry.role}
                        </span>
                      )}
                    </div>
                    {(entry.reason || entry.ticketCode || entry.orderId || entry.id !== undefined) && (
                      <p className="text-[11px] text-zinc-400 font-mono truncate">
                        {entry.ticketCode ? `Ticket: ${entry.ticketCode} • ` : ''}
                        {entry.orderId ? `Order #${entry.orderId} • ` : ''}
                        {entry.id !== undefined ? `Record #${entry.id} • ` : ''}
                        {entry.total !== undefined ? `KES ${Number(entry.total).toLocaleString()} • ` : ''}
                        {entry.reason ? `Reason: ${entry.reason}` : ''}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] text-zinc-500 font-mono shrink-0">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};