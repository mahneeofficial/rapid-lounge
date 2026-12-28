import React, { useEffect, useState } from 'react';
import {
  getOrderSlaInfo,
  getPaymentKind,
  isCompletedStatus,
  isNoShowStatus,
  parseUnitBooked,
  printThermalKot,
  splitOrderItems,
} from './kdsUtils';

export interface KdsWaiter {
  id: number;
  name: string;
  badge: string;
  is_online: boolean;
  is_blocked: boolean;
}

interface KdsOrderCardProps {
  order: any;
  waiters: KdsWaiter[];
  station: 'all' | 'bar' | 'kitchen';
  stationMap: Record<string, 'bar' | 'kitchen'>;
  selectedWaiter: string;
  onSelectWaiter: (orderId: number, waiterName: string) => void;
  onDispatch: (order: any) => void;
  onMarkReady: (order: any) => void;
  onVoid: (order: any) => void;
}

export const KdsOrderCard: React.FC<KdsOrderCardProps> = ({
  order,
  waiters,
  station,
  stationMap,
  selectedWaiter,
  onSelectWaiter,
  onDispatch,
  onMarkReady,
  onVoid,
}) => {
  const isCompleted = isCompletedStatus(order.status);
  const isNoShow = isNoShowStatus(order.status);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (isCompleted || isNoShow) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [isCompleted, isNoShow]);

  const payment = getPaymentKind(order);
  const sla = !isCompleted && !isNoShow ? getOrderSlaInfo(order.created_at, nowMs) : null;
  const { table, items, cashChangeNote } = parseUnitBooked(order.unit_booked);
  const { kitchen, bar } = splitOrderItems(items, stationMap);
  const amount = Number(order.total_amount || 0).toLocaleString();

  const badgeClass =
    payment === 'cash'
      ? 'bg-red-500/20 text-red-400 border-red-500/40'
      : payment === 'card'
      ? 'bg-sky-500/20 text-sky-400 border-sky-500/40'
      : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';

  const badgeText =
    payment === 'cash' ? `CASH ${amount}` : payment === 'card' ? `CARD ${amount}` : `PAID ${amount}`;

  return (
    <div
      className={`p-5 rounded-2xl border space-y-4 transition flex flex-col justify-between ${
        isCompleted || isNoShow
          ? 'bg-zinc-950/60 border-zinc-800 opacity-75'
          : payment === 'cash'
          ? 'bg-zinc-950 border-red-500/50 shadow-lg shadow-red-500/5 ring-1 ring-red-500/20'
          : payment === 'card'
          ? 'bg-zinc-950 border-sky-500/40 shadow-lg shadow-sky-500/5 ring-1 ring-sky-500/20'
          : 'bg-zinc-950 border-emerald-500/40 shadow-lg shadow-emerald-500/5 ring-1 ring-emerald-500/20'
      }`}
    >
      <div className="space-y-3">
        <div className="flex justify-between items-start gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
              {order.ticket_code}
            </span>
            {sla && (
              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${sla.className}`}>
                {sla.label}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`text-[10px] font-black uppercase font-mono px-2 py-0.5 rounded-lg border ${badgeClass}`}>
              {badgeText}
            </span>
            <button
              type="button"
              onClick={() => printThermalKot(order, station === 'all' ? 'ALL' : (station.toUpperCase() as 'BAR' | 'KITCHEN'), stationMap)}
              className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 transition"
              title="Print 80mm thermal KOT ticket"
            >
              KOT
            </button>
            <button
              type="button"
              onClick={() => onVoid(order)}
              className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 border border-zinc-800 transition"
              title="Void / delete test or accidental order"
            >
              Void
            </button>
          </div>
        </div>

        <div>
          <p className="text-[10px] text-zinc-500 font-mono uppercase">Deliver To Table / Section</p>
          <h5 className="font-black text-white text-base">{table}</h5>
        </div>

        {cashChangeNote && (
          <div className="p-2 rounded-xl text-[10px] font-black font-mono bg-amber-500/15 text-amber-300 border border-amber-500/40">
            {cashChangeNote}
          </div>
        )}

        {items && (
          <div className="space-y-2">
            {kitchen.length > 0 && (station === 'all' || station === 'kitchen') && (
              <div className="bg-orange-500/10 border border-orange-500/30 p-2.5 rounded-xl text-xs space-y-1">
                <p className="text-[10px] text-orange-400 font-mono uppercase font-bold">Kitchen</p>
                <p className="text-zinc-200 font-semibold leading-relaxed">{kitchen.join(', ')}</p>
              </div>
            )}
            {bar.length > 0 && (station === 'all' || station === 'bar') && (
              <div className="bg-blue-500/10 border border-blue-500/30 p-2.5 rounded-xl text-xs space-y-1">
                <p className="text-[10px] text-blue-400 font-mono uppercase font-bold">Bar / Drinks</p>
                <p className="text-zinc-200 font-semibold leading-relaxed">{bar.join(', ')}</p>
              </div>
            )}
            {kitchen.length === 0 && bar.length === 0 && (
              <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl text-xs space-y-1">
                <p className="text-[10px] text-amber-400 font-mono uppercase font-bold">Order Items</p>
                <p className="text-zinc-200 font-semibold leading-relaxed">{items}</p>
              </div>
            )}
          </div>
        )}

        <div className="bg-zinc-900/60 p-3 rounded-xl border border-zinc-800/70 text-xs text-zinc-300 space-y-0.5">
          <p className="font-semibold text-white">Customer: {order.customer_name}</p>
          <p className="text-[11px] text-zinc-400 font-mono">Phone: {order.phone}</p>
        </div>

        {!isCompleted && !isNoShow && (
          <div className={`p-2.5 rounded-xl text-[11px] font-bold border ${payment === 'cash' ? 'bg-red-500/10 text-red-300 border-red-500/30' : payment === 'card' ? 'bg-sky-500/10 text-sky-300 border-sky-500/30' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'}`}>
            {payment === 'cash'
              ? `Tell waiter: Take this to ${table} and COLLECT KES ${amount} cash.`
              : payment === 'card'
              ? `Tell waiter: CARD (PDQ) payment of KES ${amount}. Verify slip before delivery.`
              : `Tell waiter: Already PAID via M-Pesa. Deliver to ${table}.`}
          </div>
        )}
      </div>

      <div className="space-y-3 pt-3 border-t border-zinc-900">
        <div className="flex justify-between items-center text-[10px] font-mono">
          <span className="text-zinc-500">Status:</span>
          <span className={`font-bold px-2 py-0.5 rounded ${isNoShow ? 'bg-red-500/20 text-red-400' : isCompleted ? 'bg-emerald-500/20 text-emerald-400' : order.claimed_by ? 'bg-blue-500/20 text-blue-400' : 'bg-amber-500/20 text-amber-400'}`}>
            {order.claimed_by && !isCompleted && !isNoShow ? `Assigned ${order.claimed_by}` : order.status || 'PREPARING'}
          </span>
        </div>

        {!isCompleted && !isNoShow && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <select
                value={selectedWaiter}
                onChange={(e) => onSelectWaiter(order.id, e.target.value)}
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="">Select closest waiter...</option>
                {waiters.map((w) => (
                  <option key={w.id} value={w.name}>
                    {w.is_online ? '🟢 ' : ''}{w.name} ({w.badge})
                  </option>
                ))}
              </select>
              <button onClick={() => onDispatch(order)} className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-3 py-2 rounded-xl text-xs whitespace-nowrap transition">
                Dispatch
              </button>
            </div>
            {!order.status?.includes('Ready at Bar') && !order.claimed_by && (
              <button onClick={() => onMarkReady(order)} className="w-full bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 py-1.5 rounded-xl text-[11px] font-bold transition">
                ✓ Mark Drinks/Food Ready at Bar
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};