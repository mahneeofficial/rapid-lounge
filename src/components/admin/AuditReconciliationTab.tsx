import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../../supabaseClient';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

interface WaiterShiftSummary {
  id: number;
  name: string;
  badge: string;
  claimedCount: number;
  deliveredCount: number;
  cashSettlement: number;
  mpesaSettlement: number;
  cardSettlement: number;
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

interface MpesaTransaction {
  checkoutRequestId: string;
  status: string;
  expectedAmount: number;
  paidAmount: number;
  resultCode: string | null;
  resultDesc: string;
  receiptNumber: string | null;
  orderSaved: boolean;
  ticketCode: string | null;
  updatedAt: string;
}

const isDeliveredStatus = (status: string = '') => {
  const up = status.toUpperCase();
  return up.includes('DELIVERED') || up.includes('COMPLETED');
};

const getPaymentKind = (order: any): 'cash' | 'card' | 'mpesa' => {
  const method = String(order?.payment_method || '').toUpperCase();
  const status = String(order?.status || '').toUpperCase();
  const desc = String(order?.unit_booked || '').toUpperCase();

  if (method.includes('CARD') || method.includes('PDQ') || status.includes('CARD') || status.includes('PDQ')) {
    return 'card';
  }
  if (method.includes('CASH') || status.includes('CASH') || desc.includes('[CASH:')) {
    return 'cash';
  }
  return 'mpesa';
};

export const AuditReconciliationTab: React.FC = () => {
  const [view, setView] = useState<'shifts' | 'mpesa' | 'logs'>('shifts');
  const [shiftSummaries, setShiftSummaries] = useState<WaiterShiftSummary[]>([]);
  const [closedIds, setClosedIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('rl_closed_shifts_today');
      const parsed = saved ? JSON.parse(saved) : null;
      const today = new Date().toISOString().slice(0, 10);
      return parsed?.date === today && Array.isArray(parsed.ids) ? parsed.ids : [];
    } catch {
      return [];
    }
  });
  const [confirmTarget, setConfirmTarget] = useState<WaiterShiftSummary | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [logSearch, setLogSearch] = useState('');

  const [txns, setTxns] = useState<MpesaTransaction[]>([]);
  const [txnsLoading, setTxnsLoading] = useState(false);
  const [txnsError, setTxnsError] = useState('');
  const [txnSearch, setTxnSearch] = useState('');
  const [txnFilter, setTxnFilter] = useState<'all' | 'paid' | 'pending' | 'failed'>('all');

  const persistClosedIds = (nextIds: number[]) => {
    setClosedIds(nextIds);
    try {
      const today = new Date().toISOString().slice(0, 10);
      localStorage.setItem('rl_closed_shifts_today', JSON.stringify({ date: today, ids: nextIds }));
    } catch {
      // Ignore storage errors
    }
  };

  const calculateLiveShifts = useCallback(async () => {
    setLoading(true);
    const [waiterRes, orderRes] = await Promise.all([
      supabase.from('waiters').select('id, name, badge'),
      supabase.from('orders').select('claimed_by, status, total_amount, unit_booked'),
    ]);

    const waiters = waiterRes.data || [];
    const orders = orderRes.data || [];

    const summaries: WaiterShiftSummary[] = waiters.map((w) => {
      const waiterOrders = orders.filter((o) => o.claimed_by === w.name);
      const deliveredOrders = waiterOrders.filter((o) => isDeliveredStatus(String(o.status || '')));

      let cashSettlement = 0;
      let mpesaSettlement = 0;
      let cardSettlement = 0;

      deliveredOrders.forEach((o) => {
        const amt = Number(o.total_amount || 0);
        const kind = getPaymentKind(o);
        if (kind === 'cash') cashSettlement += amt;
        else if (kind === 'card') cardSettlement += amt;
        else mpesaSettlement += amt;
      });

      return {
        id: w.id,
        name: w.name,
        badge: w.badge,
        claimedCount: waiterOrders.length,
        deliveredCount: deliveredOrders.length,
        cashSettlement,
        mpesaSettlement,
        cardSettlement,
        totalSettlements: cashSettlement + mpesaSettlement + cardSettlement,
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
      const text = await res.text();
      let json: any = {};
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error('Backend did not return JSON. Verify VITE_API_BASE_URL and that your server is awake.');
      }
      if (!res.ok) throw new Error(json?.error || 'Could not load audit logs (log in again if session expired).');
      setLogs(Array.isArray(json.logs) ? json.logs : []);
    } catch (err: any) {
      setLogsError(err?.message || 'Audit log endpoint unavailable.');
    } finally {
      setLogsLoading(false);
    }
  }, []);

  const fetchMpesaTransactions = useCallback(async () => {
    setTxnsLoading(true);
    setTxnsError('');
    try {
      const res = await fetch(`${API_BASE}/api/admin/mpesa-transactions`, { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Could not load M-Pesa transactions (log in again if session expired).');
      }
      setTxns(Array.isArray(json.transactions) ? json.transactions : []);
    } catch (err: any) {
      setTxnsError(err?.message || 'M-Pesa transactions endpoint unavailable.');
    } finally {
      setTxnsLoading(false);
    }
  }, []);

  useEffect(() => {
    calculateLiveShifts();
  }, [calculateLiveShifts]);

  useEffect(() => {
    if (view === 'logs') fetchAuditLogs();
    if (view === 'mpesa') fetchMpesaTransactions();
  }, [view, fetchAuditLogs, fetchMpesaTransactions]);

  const handleConfirmCloseShift = () => {
    if (!confirmTarget) return;
    const nextIds = closedIds.includes(confirmTarget.id)
      ? closedIds
      : [...closedIds, confirmTarget.id];
    persistClosedIds(nextIds);
    setNotice(
      `Shift closed for ${confirmTarget.name} - KES ${confirmTarget.totalSettlements.toLocaleString()} reconciled (${confirmTarget.deliveredCount} delivered).`
    );
    setConfirmTarget(null);
    setTimeout(() => setNotice(''), 5000);
  };

  const handleReopenShift = (shift: WaiterShiftSummary) => {
    const nextIds = closedIds.filter((id) => id !== shift.id);
    persistClosedIds(nextIds);
    setNotice(`Shift reopened for ${shift.name}.`);
    setTimeout(() => setNotice(''), 4000);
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

  const txnStats = useMemo(() => {
    const paid = txns.filter((t) => t.status === 'paid');
    const pending = txns.filter((t) => t.status === 'pending');
    const failed = txns.filter((t) => t.status !== 'paid' && t.status !== 'pending');
    const paidTotal = paid.reduce((sum, t) => sum + Number(t.paidAmount || t.expectedAmount || 0), 0);
    return {
      total: txns.length,
      paid: paid.length,
      pending: pending.length,
      failed: failed.length,
      paidTotal,
    };
  }, [txns]);

  const filteredTxns = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    return txns.filter((t) => {
      const matchesFilter =
        txnFilter === 'all' ||
        (txnFilter === 'paid' && t.status === 'paid') ||
        (txnFilter === 'pending' && t.status === 'pending') ||
        (txnFilter === 'failed' && t.status !== 'paid' && t.status !== 'pending');
      const matchesQuery =
        !q ||
        String(t.receiptNumber || '').toLowerCase().includes(q) ||
        String(t.checkoutRequestId || '').toLowerCase().includes(q) ||
        String(t.ticketCode || '').toLowerCase().includes(q) ||
        String(t.resultDesc || '').toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [txns, txnFilter, txnSearch]);

  return (
    <div className="space-y-5">
      <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            SHIFT CLOSING, M-PESA TXNS &amp; AUDIT LOGS
          </h4>
          <p className="text-xs text-zinc-400">
            Reconcile waiter shift totals, verify M-Pesa callbacks, or inspect the admin audit trail.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          {[
            { key: 'shifts', label: 'Shift Closing' },
            { key: 'mpesa', label: 'M-Pesa Txns' },
            { key: 'logs', label: 'Audit Logs' },
          ].map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setView(btn.key as 'shifts' | 'mpesa' | 'logs')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                view === btn.key
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          ))}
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
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Cash to Hand Over:</span>
                      <span className="font-bold text-amber-300">
                        KES {shift.cashSettlement.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">M-Pesa Served:</span>
                      <span className="font-bold text-emerald-300">
                        KES {shift.mpesaSettlement.toLocaleString()}
                      </span>
                    </div>
                    {shift.cardSettlement > 0 && (
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Card (PDQ):</span>
                        <span className="font-bold text-sky-300">
                          KES {shift.cardSettlement.toLocaleString()}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-zinc-900">
                      <span className="text-zinc-400 font-bold">Total Till Settlement:</span>
                      <span className="font-black text-amber-400 text-sm">
                        KES {shift.totalSettlements.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {isClosed ? (
                    <div className="flex gap-2">
                      <span className="flex-1 text-center bg-zinc-900 text-zinc-400 border border-zinc-800 font-bold py-2.5 rounded-xl text-xs">
                        ✓ Reconciled
                      </span>
                      <button
                        type="button"
                        onClick={() => handleReopenShift(shift)}
                        className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-amber-400 border border-zinc-700 transition"
                      >
                        Undo
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmTarget(shift)}
                      className="w-full font-bold py-2.5 rounded-xl text-xs bg-amber-500 hover:bg-amber-600 text-black transition"
                    >
                      Audit &amp; Close Shift
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : view === 'mpesa' ? (
        <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono font-bold">
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
              <p className="text-zinc-500 uppercase">Verified Total</p>
              <p className="text-emerald-400 text-sm font-black mt-0.5">
                KES {txnStats.paidTotal.toLocaleString()}
              </p>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
              <p className="text-zinc-500 uppercase">Paid</p>
              <p className="text-emerald-400 text-sm font-black mt-0.5">{txnStats.paid}</p>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
              <p className="text-zinc-500 uppercase">Pending</p>
              <p className="text-amber-400 text-sm font-black mt-0.5">{txnStats.pending}</p>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
              <p className="text-zinc-500 uppercase">Failed / Mismatch</p>
              <p className="text-red-400 text-sm font-black mt-0.5">{txnStats.failed}</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Search receipt code, ticket code, checkout ID, or note..."
              value={txnSearch}
              onChange={(e) => setTxnSearch(e.target.value)}
              className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            <div className="flex gap-1.5">
              {(['all', 'paid', 'pending', 'failed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTxnFilter(f)}
                  className={`px-3 py-2 rounded-xl text-[11px] font-bold uppercase transition ${
                    txnFilter === f
                      ? 'bg-amber-500 text-black'
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
              <button
                type="button"
                onClick={fetchMpesaTransactions}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-200"
                title="Refresh M-Pesa transactions"
              >
                ↻
              </button>
            </div>
          </div>

          {txnsLoading ? (
            <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading M-Pesa transactions...</p>
          ) : txnsError ? (
            <p className="text-xs text-red-400 font-mono text-center py-6">{txnsError}</p>
          ) : filteredTxns.length === 0 ? (
            <p className="text-xs text-zinc-500 font-mono text-center py-6">
              No M-Pesa transactions match your filter.
            </p>
          ) : (
            <div className="divide-y divide-zinc-900 max-h-[420px] overflow-y-auto">
              {filteredTxns.map((t) => {
                const isPaid = t.status === 'paid';
                const isPending = t.status === 'pending';
                const displayPaid = isPaid
                  ? Number(t.paidAmount || t.expectedAmount || 0)
                  : Number(t.paidAmount || 0);

                return (
                  <div
                    key={t.checkoutRequestId}
                    className="py-3 flex flex-col sm:flex-row justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold uppercase border ${
                            isPaid
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : isPending
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-red-500/15 text-red-400 border-red-500/30'
                          }`}
                        >
                          {t.status}
                        </span>
                        <span className="font-mono font-bold text-white">
                          {t.receiptNumber || t.checkoutRequestId}
                        </span>
                        {t.ticketCode && (
                          <span className="text-[10px] font-mono text-amber-400">
                            {t.ticketCode}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 font-mono truncate">
                        Expected: KES {Number(t.expectedAmount || 0).toLocaleString()} • Paid: KES{' '}
                        {displayPaid.toLocaleString()}
                        {t.resultDesc ? ` • ${t.resultDesc}` : ''}
                      </p>
                    </div>
                    <span className="text-[10px] text-zinc-500 font-mono shrink-0">
                      {new Date(t.updatedAt).toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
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
                        {entry.ticketCode ? `Ticket: ${entry.ticketCode} ` : ''}
                        {entry.orderId ? `Order #${entry.orderId} ` : ''}
                        {entry.id !== undefined ? `Record #${entry.id} ` : ''}
                        {entry.total !== undefined ? `KES ${Number(entry.total).toLocaleString()} ` : ''}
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

      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div>
              <h5 className="text-sm font-bold text-white">
                Close Shift - {confirmTarget.name}?
              </h5>
              <p className="text-[11px] text-zinc-400 mt-1">
                Marks today&apos;s shift as reconciled (KES {confirmTarget.totalSettlements.toLocaleString()} across{' '}
                {confirmTarget.deliveredCount} delivered orders). You can click <strong>Undo</strong> later if needed.
                This does <strong>not</strong> block the worker from logging in.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCloseShift}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-black"
              >
                Confirm Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};