import React from 'react';
import type { BlockedPhone } from './cashierUtils';

interface CashierOrderRowProps {
  order: any;
  received: boolean;
  flagged?: BlockedPhone;
  onToggleHandover: (orderId: number) => void;
}

export const CashierOrderRow: React.FC<CashierOrderRowProps> = ({
  order,
  received,
  flagged,
  onToggleHandover,
}) => (
  <div
    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs ${
      flagged
        ? 'bg-red-500/10 border-red-500/60'
        : received
        ? 'bg-emerald-500/5 border-emerald-500/30'
        : 'bg-zinc-900 border-zinc-800'
    }`}
  >
    <div className="space-y-0.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] font-bold text-amber-400">
          {order.ticket_code}
        </span>
        <span className="text-zinc-400 font-mono text-[10px]">
          Waiter: <strong className="text-white">{order.claimed_by || 'Unassigned'}</strong>
        </span>
        {flagged && (
          <span
            title={flagged.reason}
            className="text-[10px] font-mono font-black bg-red-500 text-white px-2 py-0.5 rounded-md animate-pulse"
          >
            ⚠ FLAGGED NUMBER
          </span>
        )}
      </div>
      <p className="text-white font-bold">
        {order.customer_name}{' '}
        <span className="text-zinc-400 font-mono font-normal text-[11px]">
          ({order.phone || 'No phone'})
        </span>
      </p>
      <p className="text-[11px] text-zinc-400">{order.unit_booked}</p>
      {flagged && (
        <p className="text-[11px] font-bold text-red-400">Flag reason: {flagged.reason}</p>
      )}
    </div>

    <div className="flex items-center gap-3 shrink-0">
      <span className="font-mono font-black text-amber-400 text-sm">
        KES {Number(order.total_amount || 0).toLocaleString()}
      </span>
      <button
        onClick={() => onToggleHandover(Number(order.id))}
        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
          received
            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
            : 'bg-amber-500 hover:bg-amber-600 text-black'
        }`}
      >
        {received ? '✓ Received at Till' : 'Mark Cash Received'}
      </button>
    </div>
  </div>
);