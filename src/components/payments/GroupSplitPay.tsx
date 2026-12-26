import React, { useState, useEffect, useRef } from 'react';
import { emitCustomerNotification } from '../notifications/notificationCatalog';

export interface GroupContributorStatus {
  id: string;
  name: string;
  maskedPhone: string;
  amount: number;
  status: 'pending' | 'paid' | 'failed';
  statusMessage: string;
  receiptNumber: string | null;
  paidAt: string | null;
}

export interface GroupPayState {
  groupId: string;
  totalAmount: number;
  paidTotal: number;
  remainingAmount: number;
  allPaid: boolean;
  contributors: GroupContributorStatus[];
}

interface GroupSplitPayProps {
  totalAmount: number;
  cartItems?: { id: number | string; qty: number }[];
  unitBooking?: { unitId: number | string; seats?: number; nights?: number };
  tableRef?: string;
  onAllPaid: (group: GroupPayState) => void;
}

interface DraftPerson {
  name: string;
  phone: string;
  amount: string;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

const splitEvenly = (total: number, count: number): string[] => {
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  return Array.from({ length: count }, (_, i) => String(i === 0 ? base + remainder : base));
};

export const GroupSplitPay: React.FC<GroupSplitPayProps> = ({
  totalAmount,
  cartItems,
  unitBooking,
  tableRef,
  onAllPaid,
}) => {
  const [people, setPeople] = useState<DraftPerson[]>(() => {
    const shares = splitEvenly(totalAmount, 2);
    return [
      { name: 'Me', phone: '', amount: shares[0] },
      { name: 'Friend 2', phone: '', amount: shares[1] },
    ];
  });
  const [group, setGroup] = useState<GroupPayState | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const pollRef = useRef<number | null>(null);
  const prevPaidCountRef = useRef(0);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const currentSum = people.reduce((sum, p) => sum + (Math.round(Number(p.amount)) || 0), 0);
  const diff = totalAmount - currentSum;

  const handleEqualSplit = () => {
    const shares = splitEvenly(totalAmount, people.length);
    setPeople((prev) => prev.map((p, i) => ({ ...p, amount: shares[i] })));
  };

  const addPerson = () => {
    if (people.length >= 10) return;
    const next = [...people, { name: `Friend ${people.length + 1}`, phone: '', amount: '0' }];
    const shares = splitEvenly(totalAmount, next.length);
    setPeople(next.map((p, i) => ({ ...p, amount: shares[i] })));
  };

  const removePerson = (idx: number) => {
    if (people.length <= 2) return;
    const next = people.filter((_, i) => i !== idx);
    const shares = splitEvenly(totalAmount, next.length);
    setPeople(next.map((p, i) => ({ ...p, amount: shares[i] })));
  };

  const updatePerson = (idx: number, field: keyof DraftPerson, value: string) => {
    setPeople((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  };

  const startPolling = (groupId: string) => {
    stopPolling();
    pollRef.current = window.setInterval(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/group-pay/${groupId}`);
        if (!res.ok) return;
        const data: GroupPayState = await res.json();
        setGroup(data);

        const paidCount = data.contributors.filter((c) => c.status === 'paid').length;
        if (data.allPaid) {
          stopPolling();
          prevPaidCountRef.current = paidCount;
          emitCustomerNotification(
            'group_pay_complete',
            `All ${data.contributors.length} shares paid (KES ${data.totalAmount.toLocaleString()})! Sending to the bar.`
          );
          onAllPaid(data);
        } else if (paidCount > prevPaidCountRef.current) {
          prevPaidCountRef.current = paidCount;
          emitCustomerNotification(
            'group_pay_progress',
            `${paidCount} of ${data.contributors.length} paid — KES ${data.remainingAmount.toLocaleString()} remaining.`
          );
        }
      } catch {
        // Retry next tick
      }
    }, 3000);
  };

  const handleStartGroupPay = async () => {
    setError('');
    if (diff !== 0) {
      setError(`Shares must equal KES ${totalAmount.toLocaleString()} (difference: KES ${Math.abs(diff).toLocaleString()}).`);
      return;
    }
    if (people.some((p) => p.phone.replace(/\D/g, '').length < 9)) {
      setError('Enter a valid Safaricom M-Pesa number for every person.');
      return;
    }

    setSending(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/group-pay/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cartItems,
          unitBooking,
          table: tableRef,
          contributors: people.map((p) => ({
            name: p.name.trim(),
            phone: p.phone.trim(),
            amount: Math.round(Number(p.amount)),
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      setSending(false);
      if (!res.ok) {
        const errMsg = data?.error || 'Could not start group payment.';
        setError(errMsg);
        emitCustomerNotification('payment_failed', errMsg);
        return;
      }
      prevPaidCountRef.current = 0;
      setGroup(data);
      emitCustomerNotification(
        'mpesa_stk_sent',
        `Sent ${people.length} M-Pesa PIN prompts for Group ${data.groupId} (KES ${totalAmount.toLocaleString()}).`
      );
      startPolling(data.groupId);
    } catch {
      setSending(false);
      setError('Payment server offline. Please try again.');
    }
  };

  const handleRetry = async (contributorId: string) => {
    if (!group) return;
    const target = group.contributors.find((c) => c.id === contributorId);
    const res = await fetch(`${API_BASE_URL}/api/group-pay/${group.groupId}/retry/${contributorId}`, {
      method: 'POST',
    });
    if (res.ok) {
      const data: GroupPayState = await res.json();
      setGroup(data);
      emitCustomerNotification(
        'mpesa_stk_sent',
        `Re-sent M-Pesa prompt to ${target?.name || 'contributor'} for KES ${Number(target?.amount || 0).toLocaleString()}.`
      );
    }
  };

  if (group) {
    return (
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-3 text-xs">
        <div className="flex justify-between items-center">
          <span className="font-mono font-bold text-amber-400">Group {group.groupId}</span>
          <span className="font-mono text-[11px] text-emerald-400 font-bold">
            Paid: KES {group.paidTotal.toLocaleString()} / {group.totalAmount.toLocaleString()}
          </span>
        </div>

        <div className="space-y-2">
          {group.contributors.map((c) => (
            <div key={c.id} className="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2">
              <div>
                <p className="font-bold text-white">{c.name} <span className="text-zinc-400 font-mono text-[10px]">({c.maskedPhone})</span></p>
                <p className="text-[10px] text-zinc-400 font-mono">
                  KES {c.amount.toLocaleString()} {c.receiptNumber ? `• ${c.receiptNumber}` : `• ${c.statusMessage}`}
                </p>
              </div>
              {c.status === 'paid' && (
                <span className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 font-bold text-[10px]">Paid</span>
              )}
              {c.status === 'pending' && (
                <span className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold text-[10px] animate-pulse">Pending PIN</span>
              )}
              {c.status === 'failed' && (
                <button
                  type="button"
                  onClick={() => handleRetry(c.id)}
                  className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 font-bold text-[10px]"
                >
                  Retry
                </button>
              )}
            </div>
          ))}
        </div>

        {!group.allPaid && (
          <p className="text-[10px] text-zinc-400 text-center">
            Waiting for KES {group.remainingAmount.toLocaleString()} more to clear.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <p className="font-bold text-amber-400 text-[11px]">Split M-Pesa Payment ({people.length} people)</p>
        <button type="button" onClick={handleEqualSplit} className="text-[10px] text-zinc-400 hover:text-amber-400 underline">
          Split Evenly
        </button>
      </div>

      <div className="space-y-2">
        {people.map((p, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
            <input
              type="text"
              placeholder="Name"
              value={p.name}
              onChange={(e) => updatePerson(idx, 'name', e.target.value)}
              className="col-span-3 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] text-white"
            />
            <input
              type="tel"
              placeholder="07XX / 01XX"
              value={p.phone}
              onChange={(e) => updatePerson(idx, 'phone', e.target.value)}
              className="col-span-5 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] font-mono text-white"
            />
            <input
              type="number"
              min="1"
              value={p.amount}
              onChange={(e) => updatePerson(idx, 'amount', e.target.value)}
              className="col-span-3 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] font-mono text-amber-400"
            />
            {people.length > 2 && (
              <button type="button" onClick={() => removePerson(idx)} className="col-span-1 text-zinc-500 hover:text-red-400 text-xs">
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono">
        <button type="button" onClick={addPerson} className="text-amber-400 hover:text-amber-300 font-bold">
          + Add Friend
        </button>
        <span className={diff === 0 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
          {diff === 0 ? `Exact Match: KES ${totalAmount.toLocaleString()}` : `Remaining: KES ${diff.toLocaleString()}`}
        </span>
      </div>

      {error && <p className="text-[11px] text-red-400 font-bold">{error}</p>}

      <button
        type="button"
        disabled={sending || diff !== 0}
        onClick={handleStartGroupPay}
        className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-black font-extrabold text-xs transition"
      >
        {sending ? 'Sending STK Pushes...' : `Send ${people.length} M-Pesa Prompts`}
      </button>
    </div>
  );
};