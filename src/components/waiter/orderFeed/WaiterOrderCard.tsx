import React from 'react';
import {
  NO_SHOW_REASONS,
  getPaymentKind,
  isDeliveredStatus,
  isNoShowOrder,
  parseUnitBooked,
} from './orderFeedUtils';

interface WaiterOrderCardProps {
  order: any;
  username: string;
  isNoShowOpen: boolean;
  noShowReason: string;
  onChangeNoShowReason: (reason: string) => void;
  onOpenNoShow: (orderId: number) => void;
  onCancelNoShow: () => void;
  onConfirmNoShow: (order: any) => void;
  onClaim: (order: any) => void;
  onDeliver: (order: any) => void;
}

export const WaiterOrderCard: React.FC<WaiterOrderCardProps> = ({
  order,
  username,
  isNoShowOpen,
  noShowReason,
  onChangeNoShowReason,
  onOpenNoShow,
  onCancelNoShow,
  onConfirmNoShow,
  onClaim,
  onDeliver,
}) => {
  const isClaimedByMe = order.claimed_by === username;
  const isDelivered = isDeliveredStatus(String(order.status || ''));
  const isNoShow = isNoShowOrder(String(order.status || ''));
  const payment = getPaymentKind(order);
  const { table, items, cashChangeNote } = parseUnitBooked(order.unit_booked);
  const amount = Number(order.total_amount || 0).toLocaleString();

  return (
    <div
      className={`bg-zinc-950 border p-4 rounded-xl space-y-3 text-xs ${
        isNoShow
          ? 'border-red-500/30 opacity-75'
          : isDelivered
          ? 'border-zinc-800 opacity-75'
          : isClaimedByMe
          ? 'border-amber-500/60 ring-1 ring-amber-500/20'
          : 'border-zinc-800'
      }`}
    >
      <div className="flex justify-between items-start gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
              {order.ticket_code}
            </span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold border ${
                payment === 'cash'
                  ? 'bg-red-500/15 text-red-400 border-red-500/40'
                  : payment === 'card'
                  ? 'bg-sky-500/15 text-sky-400 border-sky-500/40'
                  : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
              }`}
            >
              {payment === 'cash' ? 'CASH' : payment === 'card' ? 'CARD' : 'M-PESA'}
            </span>
            {isClaimedByMe && !isDelivered && !isNoShow && (
              <span className="text-[10px] bg-blue-500/20 text-blue-400 border border-blue-500/40 px-2 py-0.5 rounded font-mono font-bold">
                ASSIGNED TO YOU
              </span>
            )}
            {isNoShow && (
              <span className="text-[10px] bg-red-500/15 text-red-400 border border-red-500/40 px-2 py-0.5 rounded font-mono font-bold">
                NO-SHOW (LOGGED)
              </span>
            )}
            {isDelivered && order.delivered_at && (
              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-mono font-bold">
                Delivered {order.delivered_at}
              </span>
            )}
          </div>
          <h5 className="font-black text-white text-sm">{table}</h5>
          <p className="text-[11px] text-zinc-400">
            {order.customer_name} ({order.phone})
          </p>
          {items && <p className="text-[11px] text-zinc-200 font-semibold">{items}</p>}
        </div>

        <span className="font-black text-amber-400 font-mono text-sm whitespace-nowrap">
          KES {amount}
        </span>
      </div>

      {!isDelivered && !isNoShow && cashChangeNote && (
        <div className="p-2.5 rounded-lg text-[11px] font-black font-mono bg-amber-500/15 text-amber-300 border border-amber-500/50">
          {cashChangeNote}
        </div>
      )}

      {!isDelivered && !isNoShow && (
        <div
          className={`p-2.5 rounded-lg text-[11px] font-bold border ${
            payment === 'cash'
              ? 'bg-red-500/15 text-red-300 border-red-500/40'
              : payment === 'card'
              ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
          }`}
        >
          {payment === 'cash'
            ? `COLLECT CASH (KES ${amount}): Confirm the guest is seated before pouring expensive drinks.`
            : payment === 'card'
            ? `CARD (PDQ) ORDER (KES ${amount}): Confirm PDQ receipt slip before completing delivery.`
            : 'ALREADY PAID (M-Pesa): Deliver order only - do NOT collect payment.'}
        </div>
      )}

      {isNoShowOpen && !isDelivered && !isNoShow && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/40 space-y-2">
          <p className="text-[10px] font-mono font-bold text-red-300 uppercase">
            Select Reason (Sent to Manager &amp; Customer Tracker)
          </p>
          <select
            value={noShowReason}
            onChange={(e) => onChangeNoShowReason(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-[11px] text-white font-bold"
          >
            {NO_SHOW_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancelNoShow}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 font-bold text-[10px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirmNoShow(order)}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-[10px]"
            >
              Confirm No-Show
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-zinc-900">
        <span className="text-zinc-500 font-mono">
          {order.claimed_by ? (
            <>
              Waiter: <strong className="text-white">{order.claimed_by}</strong>
            </>
          ) : (
            <>
              Status: <strong className="text-white">{order.status || 'Pending Dispatch'}</strong>
            </>
          )}
        </span>

        <div className="flex flex-wrap gap-2">
          {!order.claimed_by && !isDelivered && !isNoShow && (
            <button
              onClick={() => onClaim(order)}
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-3 py-1.5 rounded-lg text-[11px] transition"
            >
              Claim Order
            </button>
          )}

          {isClaimedByMe && !isDelivered && !isNoShow && (
            <>
              <button
                onClick={() => onOpenNoShow(order.id)}
                className="bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/40 font-bold px-3 py-1.5 rounded-lg text-[11px] transition"
              >
                Mark No-Show
              </button>
              <button
                onClick={() => onDeliver(order)}
                className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold px-3 py-1.5 rounded-lg text-[11px] transition"
              >
                {payment === 'cash' ? 'Cash Collected & Delivered' : 'Mark Delivered'}
              </button>
            </>
          )}

          {isDelivered && <span className="text-emerald-400 font-bold font-mono">✓ Completed</span>}
          {isNoShow && <span className="text-red-400 font-bold font-mono">✕ Flagged for Check</span>}
        </div>
      </div>
    </div>
  );
};