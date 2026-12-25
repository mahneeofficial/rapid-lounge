import React, { useState, useEffect, useRef } from 'react';

export interface SplitRow {
  id: number;
  phone: string;
  amount: string;
  status: 'idle' | 'sending' | 'waiting' | 'paid' | 'failed';
  message?: string;
}

interface SplitBillPanelProps {
  defaultPhone: string;
  totalPayable: number;
  onAllPaid: (receiptSummary: string) => void;
}

export const SplitBillPanel: React.FC<SplitBillPanelProps> = ({
  defaultPhone,
  totalPayable,
  onAllPaid,
}) => {
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';
  const timersRef = useRef<Record<number, number>>({});

  const [rows, setRows] = useState<SplitRow[]>([
    { id: 1, phone: defaultPhone, amount: String(Math.ceil(totalPayable / 2)), status: 'idle' },
    { id: 2, phone: '', amount: String(Math.floor(totalPayable / 2)), status: 'idle' },
  ]);

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((t) => window.clearInterval(t));
    };
  }, []);

  const paidTotal = rows
    .filter((r) => r.status === 'paid')
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

  const plannedTotal = rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const remainingToAssign = Math.max(0, totalPayable - plannedTotal);

  const updateRow = (id: number, patch: Partial<SplitRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    const nextId = Date.now();
    setRows((prev) => [
      ...prev,
      {
        id: nextId,
        phone: '',
        amount: remainingToAssign > 0 ? String(remainingToAssign) : '',
        status: 'idle',
      },
    ]);
  };

  const removeRow = (id: number) => {
    if (timersRef.current[id]) {
      window.clearInterval(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const splitEqually = () => {
    if (rows.length === 0) return;
    const base = Math.floor(totalPayable / rows.length);
    const remainder = totalPayable - base * rows.length;
    setRows((prev) =>
      prev.map((r, i) =>
        r.status === 'paid'
          ? r
          : { ...r, amount: String(i === 0 ? base + remainder : base) }
      )
    );
  };

  const sendPromptForRow = async (row: SplitRow) => {
    const cleanPhone = row.phone.trim();
    const amt = Math.round(Number(row.amount) || 0);
    if (!cleanPhone || amt <= 0) {
      updateRow(row.id, { status: 'failed', message: 'Enter valid phone & amount.' });
      return;
    }

    if (timersRef.current[row.id]) {
      window.clearInterval(timersRef.current[row.id]);
      delete timersRef.current[row.id];
    }

    updateRow(row.id, { status: 'sending', message: 'Sending STK prompt...' });

    try {
      const res = await fetch(`${API_BASE_URL}/api/stk-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          amount: amt,
          table: `Split-${row.id}`,
        }),
      });
      const data = await res.json();

      if (!res.ok || String(data.ResponseCode) !== '0' || !data.CheckoutRequestID) {
        updateRow(row.id, {
          status: 'failed',
          message:
            data?.details?.errorMessage ||
            data?.errorMessage ||
            data?.error ||
            'STK push failed.',
        });
        return;
      }

      const checkoutReqId = data.CheckoutRequestID;
      updateRow(row.id, { status: 'waiting', message: 'Waiting for PIN...' });

      let attempts = 0;
      timersRef.current[row.id] = window.setInterval(async () => {
        attempts++;
        try {
          const qRes = await fetch(`${API_BASE_URL}/api/stk-query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ checkoutRequestId: checkoutReqId }),
          });
          const qData = await qRes.json();
          const code = String(qData.ResultCode ?? '').trim();

          if (code === 'PENDING' || code === '') {
            if (attempts >= 20) {
              window.clearInterval(timersRef.current[row.id]);
              delete timersRef.current[row.id];
              updateRow(row.id, { status: 'failed', message: 'Timed out before PIN.' });
            }
            return;
          }

          window.clearInterval(timersRef.current[row.id]);
          delete timersRef.current[row.id];

          if (code === '0') {
            const receipt = qData.MpesaReceiptNumber || 'PAID';
            updateRow(row.id, { status: 'paid', message: `Paid (${receipt})` });
            setRows((current) => {
              const totalPaidNow = current
                .map((item) =>
                  item.id === row.id ? { ...item, status: 'paid' as const } : item
                )
                .filter((item) => item.status === 'paid')
                .reduce((s, item) => s + (Number(item.amount) || 0), 0);

              if (totalPaidNow >= totalPayable) {
                onAllPaid(`Split Paid KES ${totalPaidNow.toLocaleString()}`);
              }
              return current;
            });
          } else {
            updateRow(row.id, {
              status: 'failed',
              message: qData.ResultDesc || 'Cancelled or declined.',
            });
          }
        } catch {
          if (attempts >= 20) {
            window.clearInterval(timersRef.current[row.id]);
            delete timersRef.current[row.id];
            updateRow(row.id, { status: 'failed', message: 'Could not check status.' });
          }
        }
      }, 3000);
    } catch {
      updateRow(row.id, { status: 'failed', message: 'Payment server offline.' });
    }
  };

  const sendAllPending = () => {
    rows.forEach((r) => {
      if (r.status === 'idle' || r.status === 'failed') {
        sendPromptForRow(r);
      }
    });
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 text-left space-y-3">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono text-zinc-400">
          Paid:{' '}
          <strong className="text-emerald-400">
            KES {paidTotal.toLocaleString()}
          </strong>{' '}
          / {totalPayable.toLocaleString()}
        </span>
        <button
          type="button"
          onClick={splitEqually}
          className="text-[10px] text-amber-400 hover:underline font-bold"
        >
          Split Equally
        </button>
      </div>

      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
        {rows.map((row, idx) => (
          <div
            key={row.id}
            className="bg-zinc-900 border border-zinc-800 rounded-xl p-2 space-y-1.5"
          >
            <div className="flex items-center gap-1.5">
              <input
                type="tel"
                disabled={row.status === 'paid' || row.status === 'waiting'}
                placeholder={`Friend ${idx + 1} (07XX / 011X)`}
                value={row.phone}
                onChange={(e) => updateRow(row.id, { phone: e.target.value })}
                className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] text-white font-mono"
              />
              <input
                type="number"
                disabled={row.status === 'paid' || row.status === 'waiting'}
                placeholder="KES"
                value={row.amount}
                onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                className="w-20 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] text-amber-400 font-mono"
              />
              {rows.length > 1 && row.status !== 'paid' && row.status !== 'waiting' && (
                <button
                  type="button"
                  onClick={() => removeRow(row.id)}
                  className="text-zinc-500 hover:text-red-400 text-xs px-1"
                  title="Remove friend"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-mono ${
                  row.status === 'paid'
                    ? 'text-emerald-400 font-bold'
                    : row.status === 'failed'
                    ? 'text-red-400'
                    : row.status === 'waiting' || row.status === 'sending'
                    ? 'text-amber-400'
                    : 'text-zinc-500'
                }`}
              >
                {row.message || 'Ready to send prompt'}
              </span>

              {row.status !== 'paid' && (
                <button
                  type="button"
                  disabled={row.status === 'waiting' || row.status === 'sending'}
                  onClick={() => sendPromptForRow(row)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-400 border border-amber-500/40 text-[10px] font-bold shrink-0"
                >
                  {row.status === 'failed' ? 'Retry' : row.status === 'waiting' ? 'Waiting...' : 'Send'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={addRow}
          className="text-[11px] text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg font-bold"
        >
          + Add Friend
        </button>

        <button
          type="button"
          onClick={sendAllPending}
          className="text-[11px] bg-amber-500 hover:bg-amber-600 text-black font-extrabold px-3.5 py-1.5 rounded-lg transition"
        >
          Send All Prompts
        </button>
      </div>
    </div>
  );
};