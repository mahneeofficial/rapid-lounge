import React, { useState, useMemo } from 'react';

interface LeaderboardSectionProps {
  orders: any[];
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({ orders }) => {
  const [commissionPct, setCommissionPct] = useState(5);

  const leaderboard = useMemo(() => {
    const map: Record<string, { orders: number; sales: number }> = {};
    orders.forEach((o) => {
      const staff = o.claimed_by || 'Unassigned';
      if (!map[staff]) map[staff] = { orders: 0, sales: 0 };
      map[staff].orders += 1;
      map[staff].sales += Number(o.total_amount || 0);
    });
    return Object.entries(map)
      .map(([name, stats]) => ({
        name,
        orders: stats.orders,
        sales: stats.sales,
        payout: Math.round((stats.sales * commissionPct) / 100),
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [orders, commissionPct]);

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            Waiter Sales &amp; Commission Leaderboard
          </h4>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Automatically calculates payout bonuses based on total claimed order revenue.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-zinc-400 font-mono">Bonus %:</span>
          <input
            type="number"
            min={0}
            max={50}
            value={commissionPct}
            onChange={(e) => setCommissionPct(Number(e.target.value) || 0)}
            className="w-16 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-1.5 text-amber-400 font-mono font-bold text-center"
          />
        </div>
      </div>

      <div className="space-y-2">
        {leaderboard.length === 0 ? (
          <p className="text-xs text-zinc-500 font-mono text-center py-6">No orders yet.</p>
        ) : (
          leaderboard.map((row, idx) => (
            <div
              key={row.name}
              className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 font-mono font-black flex items-center justify-center">
                  #{idx + 1}
                </span>
                <div>
                  <p className="font-bold text-white">{row.name}</p>
                  <p className="text-[10px] text-zinc-400 font-mono">{row.orders} orders</p>
                </div>
              </div>
              <div className="text-right font-mono">
                <p className="font-bold text-white">KES {row.sales.toLocaleString()}</p>
                <p className="text-[10px] text-emerald-400">
                  Bonus ({commissionPct}%): KES {row.payout.toLocaleString()}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};