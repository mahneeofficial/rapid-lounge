import React, { useMemo, useState } from 'react';

export interface MpesaTransaction {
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

interface AuditMpesaViewProps {
  txns: MpesaTransaction[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
}

export const AuditMpesaView: React.FC<AuditMpesaViewProps> = ({
  txns,
  loading,
  error,
  onRefresh,
}) => {
  const [txnSearch, setTxnSearch] = useState('');
  const [txnFilter, setTxnFilter] = useState<'all' | 'paid' | 'pending' | 'failed'>('all');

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
    <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono font-bold">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
          <p className="text-zinc-500 uppercase">Verified Total</p>
          <p className="text-emerald-400 text-sm font-black mt-0.5">KES {txnStats.paidTotal.toLocaleString()}</p>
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
              className={`px-3 py-2 rounded-xl text-[11px] font-bold uppercase transition ${txnFilter === f ? 'bg-amber-500 text-black' : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'}`}
            >
              {f}
            </button>
          ))}
          <button type="button" onClick={onRefresh} className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-200" title="Refresh M-Pesa transactions">
            ↻
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading M-Pesa transactions...</p>
      ) : error ? (
        <p className="text-xs text-red-400 font-mono text-center py-6">{error}</p>
      ) : filteredTxns.length === 0 ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-6">No M-Pesa transactions match your filter.</p>
      ) : (
        <div className="divide-y divide-zinc-900 max-h-[420px] overflow-y-auto">
          {filteredTxns.map((t) => {
            const isPaid = t.status === 'paid';
            const isPending = t.status === 'pending';
            const displayPaid = isPaid ? Number(t.paidAmount || t.expectedAmount || 0) : Number(t.paidAmount || 0);

            return (
              <div key={t.checkoutRequestId} className="py-3 flex flex-col sm:flex-row justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold uppercase border ${isPaid ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : isPending ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-red-500/15 text-red-400 border-red-500/30'}`}>
                      {t.status}
                    </span>
                    <span className="font-mono font-bold text-white">{t.receiptNumber || t.checkoutRequestId}</span>
                    {t.ticketCode && <span className="text-[10px] font-mono text-amber-400">{t.ticketCode}</span>}
                  </div>
                  <p className="text-[11px] text-zinc-400 font-mono truncate">
                    Expected: KES {Number(t.expectedAmount || 0).toLocaleString()} • Paid: KES {displayPaid.toLocaleString()}
                    {t.resultDesc ? ` • ${t.resultDesc}` : ''}
                  </p>
                </div>
                <span className="text-[10px] text-zinc-500 font-mono shrink-0">{new Date(t.updatedAt).toLocaleString()}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};