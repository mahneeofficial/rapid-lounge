import React from 'react';

interface OrderSuccessCardProps {
  orderSubmitted: {
    ticketCode: string;
    method: 'mpesa' | 'cash';
    total: number;
    table: string;
  };
  onPlaceAnother: () => void;
}

export const OrderSuccessCard: React.FC<OrderSuccessCardProps> = ({
  orderSubmitted,
  onPlaceAnother,
}) => (
  <div
    className={`bg-zinc-950 border p-6 rounded-2xl text-center space-y-3 ${
      orderSubmitted.method === 'cash' ? 'border-amber-500/50' : 'border-emerald-500/40'
    }`}
  >
    <div
      className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto text-xl font-bold border ${
        orderSubmitted.method === 'cash'
          ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
      }`}
    >
      {orderSubmitted.method === 'cash' ? '💵' : '✓'}
    </div>
    <h5 className="text-sm font-bold text-white">Sent to Bartender Dispatch!</h5>
    <p className="text-[11px] text-zinc-400">
      {orderSubmitted.method === 'cash'
        ? `Have KES ${orderSubmitted.total.toLocaleString()} cash ready at ${orderSubmitted.table}.`
        : `Verified M-Pesa order is being prepared for ${orderSubmitted.table}.`}
    </p>
    <div className="bg-zinc-900 p-3 rounded-xl text-amber-400 font-mono text-lg font-black tracking-widest border border-zinc-800">
      {orderSubmitted.ticketCode}
    </div>
    <button
      onClick={onPlaceAnother}
      className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold py-2.5 rounded-xl text-xs transition"
    >
      Place Another Order
    </button>
  </div>
);