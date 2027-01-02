import React, { useState, useEffect, useCallback } from 'react';
import { adminFetchTable, adminInsert, adminUpdate } from '../../utils/adminApi';
import { AuditMpesaView, type MpesaTransaction } from './audit/AuditMpesaView';
import { AuditLogsView, type AuditLogEntry } from './audit/AuditLogsView';
import {
  computeZReportTotals,
  openWhatsAppZReport,
  printZReport,
  type ZReportShiftSummary,
} from './audit/zReportUtils';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const CLOSED_SHIFTS_STORAGE_KEY = 'rl_closed_shifts_today';
const CLOSED_SHIFTS_SETTING_KEY = 'closed_shifts_today';

const isDeliveredStatus = (status: string = '') => {
  const up = status.toUpperCase();
  return up.includes('DELIVERED') || up.includes('COMPLETED');
};

const getPaymentKind = (order: any): 'cash' | 'card' | 'mpesa' | 'pending' => {
  const method = String(order?.payment_method || '').toUpperCase();
  const status = String(order?.status || '').toUpperCase();
  const desc = String(order?.unit_booked || '').toUpperCase();

  if (
    status.includes('VERIFY SMS') ||
    status.includes('PENDING') ||
    status.includes('AWAITING') ||
    status.includes('UNVERIFIED')
  ) {
    return 'pending';
  }
  if (method.includes('CARD') || method.includes('PDQ') || status.includes('CARD') || status.includes('PDQ')) {
    return 'card';
  }
  if (method.includes('CASH') || status.includes('CASH') || desc.includes('[CASH:')) {
    return 'cash';
  }
  return 'mpesa';
};

export const AuditReconciliationTab: React.FC = () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [view, setView] = useState<'shifts' | 'mpesa' | 'logs'>('shifts');
  const [shiftSummaries, setShiftSummaries] = useState<ZReportShiftSummary[]>([]);
  const [closedSettingId, setClosedSettingId] = useState<number | string | null>(null);
  const [closedIds, setClosedIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(CLOSED_SHIFTS_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed?.date === todayStr && Array.isArray(parsed.ids) ? parsed.ids : [];
    } catch {
      return [];
    }
  });
  const [confirmTarget, setConfirmTarget] = useState<ZReportShiftSummary | null>(null);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState('');

  const [txns, setTxns] = useState<MpesaTransaction[]>([]);
  const [txnsLoading, setTxnsLoading] = useState(false);
  const [txnsError, setTxnsError] = useState('');

  const persistClosedIds = async (nextIds: number[]) => {
    try {
      setErrorMsg('');
      const payloadStr = JSON.stringify({ date: todayStr, ids: nextIds });
      if (closedSettingId !== null) {
        await adminUpdate('lounge_settings', closedSettingId, { setting_value: payloadStr });
      } else {
        const inserted = await adminInsert<any>('lounge_settings', {
          setting_key: CLOSED_SHIFTS_SETTING_KEY,
          setting_value: payloadStr,
        });
        const row = Array.isArray(inserted) ? inserted[0] : inserted;
        if (row?.id !== undefined && row?.id !== null) setClosedSettingId(row.id);
      }
      setClosedIds(nextIds);
      localStorage.setItem(CLOSED_SHIFTS_STORAGE_KEY, payloadStr);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not sync closed shifts to Supabase.');
    }
  };

  const calculateLiveShifts = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [waiters, allOrders, settingRows] = await Promise.all([
        adminFetchTable<any>('waiters', { select: 'id,name,badge' }),
        adminFetchTable<any>('orders', {
          select: 'claimed_by,status,total_amount,unit_booked,payment_method,created_at',
          limit: 1000,
        }),
        adminFetchTable<any>('lounge_settings', {
          select: 'id,setting_value',
          eq: `setting_key:${CLOSED_SHIFTS_SETTING_KEY}`,
          limit: 1,
        }),
      ]);

      const orders = allOrders.filter((o: any) => !o.created_at || String(o.created_at).slice(0, 10) === todayStr);
      const settingRow = settingRows[0] || null;

      if (settingRow) {
        if (settingRow.id !== undefined && settingRow.id !== null) {
          setClosedSettingId(settingRow.id);
        }
        try {
          const parsed = settingRow.setting_value
            ? JSON.parse(String(settingRow.setting_value))
            : null;
          if (parsed?.date === todayStr && Array.isArray(parsed.ids)) {
            setClosedIds(parsed.ids);
            localStorage.setItem(CLOSED_SHIFTS_STORAGE_KEY, JSON.stringify(parsed));
          } else {
            setClosedIds([]);
            localStorage.removeItem(CLOSED_SHIFTS_STORAGE_KEY);
          }
        } catch {
          // Ignore malformed JSON
        }
      }

      setShiftSummaries(
        waiters.map((w: any) => {
          const waiterOrders = orders.filter((o: any) => o.claimed_by === w.name);
          const deliveredOrders = waiterOrders.filter((o: any) => isDeliveredStatus(String(o.status || '')));
          let cashSettlement = 0;
          let mpesaSettlement = 0;
          let cardSettlement = 0;

          deliveredOrders.forEach((o: any) => {
            const amt = Number(o.total_amount || 0);
            const kind = getPaymentKind(o);
            if (kind === 'cash') cashSettlement += amt;
            else if (kind === 'card') cardSettlement += amt;
            else if (kind === 'mpesa') mpesaSettlement += amt;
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
        })
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not calculate live shift reconciliations.');
    } finally {
      setLoading(false);
    }
  }, [todayStr]);

  const fetchAuditLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError('');
    try {
      const res = await fetch(`${API_BASE}/api/audit-logs`, { credentials: 'include' });
      const json = JSON.parse(await res.text());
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
      if (!res.ok) throw new Error(json?.error || 'Could not load M-Pesa transactions (log in again if session expired).');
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

  const handleConfirmCloseShift = async () => {
    if (!confirmTarget) return;
    const nextIds = closedIds.includes(confirmTarget.id) ? closedIds : [...closedIds, confirmTarget.id];
    const target = confirmTarget;
    setConfirmTarget(null);
    await persistClosedIds(nextIds);
    setNotice(
      `Shift closed for ${target.name} — KES ${target.totalSettlements.toLocaleString()} reconciled (${target.deliveredCount} delivered).`
    );
    setTimeout(() => setNotice(''), 5000);
  };

  const handleReopenShift = async (shift: ZReportShiftSummary) => {
    await persistClosedIds(closedIds.filter((id) => id !== shift.id));
    setNotice(`Shift reopened for ${shift.name}.`);
    setTimeout(() => setNotice(''), 4000);
  };

  const totals = computeZReportTotals(shiftSummaries, closedIds);

  return (
    <div className="space-y-5">
      <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            SHIFT CLOSING, M-PESA TXNS &amp; AUDIT LOGS
          </h4>
          <p className="text-xs text-zinc-400">
            Reconcile waiter shift totals ({todayStr}), print/share Z-Report, verify M-Pesa callbacks, or inspect audit logs.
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
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-300 text-xs font-semibold px-4 py-3 rounded-xl">
          Error: {errorMsg}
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
          <div className="space-y-4">
            <div className="bg-zinc-950 border border-amber-500/30 p-4 rounded-2xl flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full lg:w-auto font-mono text-xs">
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase">Cash</p>
                  <p className="font-bold text-amber-300">KES {totals.cash.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase">M-Pesa</p>
                  <p className="font-bold text-emerald-400">KES {totals.mpesa.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase">Card (PDQ)</p>
                  <p className="font-bold text-sky-300">KES {totals.card.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase">Grand Total</p>
                  <p className="font-black text-amber-400">KES {totals.grandTotal.toLocaleString()}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 w-full lg:w-auto justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => printZReport(shiftSummaries, closedIds)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/40 transition"
                >
                  Print Z-Report
                </button>
                <button
                  type="button"
                  onClick={() => openWhatsAppZReport(shiftSummaries, closedIds)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition"
                >
                  WhatsApp Z-Report
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {shiftSummaries.map((shift) => {
                const isClosed = closedIds.includes(shift.id);
                return (
                  <div key={shift.id} className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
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
                          Reconciled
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
          </div>
        )
      ) : view === 'mpesa' ? (
        <AuditMpesaView
          txns={txns}
          loading={txnsLoading}
          error={txnsError}
          onRefresh={fetchMpesaTransactions}
        />
      ) : (
        <AuditLogsView
          logs={logs}
          loading={logsLoading}
          error={logsError}
          onRefresh={fetchAuditLogs}
        />
      )}

      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div>
              <h5 className="text-sm font-bold text-white">Close Shift {confirmTarget.name}?</h5>
              <p className="text-[11px] text-zinc-400 mt-1">
                Marks today&apos;s shift as reconciled (KES{' '}
                {confirmTarget.totalSettlements.toLocaleString()} across{' '}
                {confirmTarget.deliveredCount} delivered orders). You can click{' '}
                <strong>Undo</strong> later if needed. This does <strong>not</strong> block the
                worker from logging in.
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