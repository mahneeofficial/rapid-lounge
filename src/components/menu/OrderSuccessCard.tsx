import React, { useEffect, useState } from 'react';
import { supabase } from '../../supabaseClient';

interface OrderSuccessCardProps {
  orderSubmitted: {
    ticketCode: string;
    method: 'mpesa' | 'cash';
    total: number;
    table: string;
  };
  onPlaceAnother: () => void;
}

interface LiveOrderStatus {
  status: string;
  claimed_by: string | null;
  delivered_at: string | null;
}

const getStepIndex = (status: string, claimedBy: string | null): number => {
  const s = (status || '').toLowerCase();
  if (s.includes('delivered') || s.includes('completed')) return 3;
  if (s.includes('dispatched') || claimedBy) return 2;
  if (s.includes('ready')) return 1;
  return 0;
};

const STEPS = ['Received', 'Ready at Bar', 'On the Way', 'Delivered'];

export const OrderSuccessCard: React.FC<OrderSuccessCardProps> = ({
  orderSubmitted,
  onPlaceAnother,
}) => {
  const [live, setLive] = useState<LiveOrderStatus | null>(null);
  const [liveTime, setLiveTime] = useState(new Date().toLocaleTimeString());

  useEffect(() => {
    const clock = setInterval(() => {
      setLiveTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(clock);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      if (document.hidden) return;
      const { data } = await supabase
        .from('orders')
        .select('status, claimed_by, delivered_at')
        .eq('ticket_code', orderSubmitted.ticketCode)
        .maybeSingle();
      if (active && data) {
        setLive(data as LiveOrderStatus);
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    const onVisibility = () => {
      if (!document.hidden) fetchStatus();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [orderSubmitted.ticketCode]);

  const currentStep = getStepIndex(live?.status || '', live?.claimed_by || null);
  const isDelivered = currentStep === 3;

  return (
    <div
      className={`relative overflow-hidden select-none print:hidden bg-zinc-950 border p-5 rounded-2xl text-center space-y-4 ${
        isDelivered
          ? 'border-emerald-500/60'
          : orderSubmitted.method === 'cash'
          ? 'border-amber-500/50'
          : 'border-emerald-500/40'
      }`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Subtle Diagonal Anti-Screenshot Watermark */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.05] rotate-[-24deg]">
        <p className="text-2xl font-black tracking-widest text-amber-400 whitespace-nowrap font-mono">
          RAPID VOI • {orderSubmitted.ticketCode}
        </p>
      </div>

      <div
        className={`relative w-12 h-12 rounded-2xl flex items-center justify-center mx-auto text-xl font-bold border ${
          isDelivered
            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
            : orderSubmitted.method === 'cash'
            ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
        }`}
      >
        {isDelivered ? '🎉' : orderSubmitted.method === 'cash' ? '💵' : '✓'}
      </div>

      <div className="relative space-y-1">
        <h5 className="text-sm font-bold text-white">
          {isDelivered ? 'Order Delivered!' : 'Sent to Bartender Dispatch!'}
        </h5>
        <p className="text-[11px] text-zinc-400">
          {orderSubmitted.method === 'cash'
            ? `Have KES ${orderSubmitted.total.toLocaleString()} cash ready at ${orderSubmitted.table}.`
            : `Verified M-Pesa order is being prepared for ${orderSubmitted.table}.`}
        </p>
      </div>

      <div className="relative bg-zinc-900 p-3 rounded-xl text-amber-400 font-mono text-lg font-black tracking-widest border border-zinc-800">
        {orderSubmitted.ticketCode}
      </div>

      {/* Live 4-Step Order Tracker */}
      <div className="relative bg-zinc-900/70 border border-zinc-800/80 rounded-xl p-3 space-y-2.5 text-left">
        <div className="flex justify-between items-center text-[10px] font-mono">
          <span className="text-zinc-400 uppercase font-bold tracking-wider">
            Live Order Status
          </span>
          <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
            <span className={`w-1.5 h-1.5 rounded-full bg-emerald-400 ${isDelivered ? '' : 'animate-ping'}`} />
            {isDelivered ? 'Complete' : `Live • ${liveTime}`}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {STEPS.map((label, idx) => {
            const done = idx <= currentStep;
            return (
              <div key={label} className="space-y-1 text-center">
                <div
                  className={`h-1.5 rounded-full transition-colors duration-300 ${
                    done ? 'bg-amber-400' : 'bg-zinc-800'
                  }`}
                />
                <span
                  className={`block text-[9px] font-mono leading-tight ${
                    done ? 'text-white font-bold' : 'text-zinc-600'
                  }`}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>

        <p className="text-[10px] text-zinc-300 font-mono text-center pt-1 border-t border-zinc-800/80">
          {live?.claimed_by && !isDelivered
            ? `Waiter ${live.claimed_by} is bringing your order`
            : live?.status || 'Awaiting Bartender confirmation...'}
        </p>
      </div>

      <button
        onClick={onPlaceAnother}
        className="relative w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold py-2.5 rounded-xl text-xs transition"
      >
        Place Another Order
      </button>
    </div>
  );
};