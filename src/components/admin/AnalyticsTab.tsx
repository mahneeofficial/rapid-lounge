import React, { useState, useEffect, useCallback } from 'react';
import { adminFetchTable } from '../../utils/adminApi';

type ChartMode = 'hours' | 'revenue' | 'units';

interface HourBucket {
  hour: number;
  label: string;
  orders: number;
  revenue: number;
}

const to12Hour = (hour24: number): string => {
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${h12} ${period}`;
};

export const AnalyticsTab: React.FC = () => {
  const [chartMode, setChartMode] = useState<ChartMode>('hours');
  const [totalUnits, setTotalUnits] = useState(0);
  const [bookedUnits, setBookedUnits] = useState(0);
  const [hourData, setHourData] = useState<HourBucket[]>([]);
  const [dailyData, setDailyData] = useState<{ day: string; revenue: number; count: number }[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [unitsData, ordersData, resvData] = await Promise.all([
        adminFetchTable<any>('inventory_units', { select: 'id,status,booked_seats,total_seats' }),
        adminFetchTable<any>('orders', { select: 'total_amount,created_at', limit: 1000 }),
        adminFetchTable<any>('reservations', { select: 'total_amount,created_at', limit: 1000 }),
      ]);

      setTotalUnits(unitsData.length);
      const booked = unitsData.filter(
        (u) => u.status === 'booked' || Number(u.booked_seats || 0) >= Number(u.total_seats || 1)
      ).length;
      setBookedUnits(booked);

      const combined = [...ordersData, ...resvData];
      setTotalOrders(combined.length);
      setTotalRevenue(combined.reduce((sum, r) => sum + Number(r.total_amount || 0), 0));

      const buckets: HourBucket[] = Array.from({ length: 24 }, (_, hour) => ({
        hour,
        label: to12Hour(hour),
        orders: 0,
        revenue: 0,
      }));

      const dayMap = new Map<string, { revenue: number; count: number }>();

      for (const row of combined) {
        if (!row.created_at) continue;
        const d = new Date(row.created_at);
        if (Number.isNaN(d.getTime())) continue;
        const h = d.getHours();
        const amt = Number(row.total_amount || 0);
        buckets[h].orders += 1;
        buckets[h].revenue += amt;

        const dayKey = d.toISOString().slice(0, 10);
        const prev = dayMap.get(dayKey) || { revenue: 0, count: 0 };
        dayMap.set(dayKey, { revenue: prev.revenue + amt, count: prev.count + 1 });
      }

      setHourData(buckets);
      setDailyData(
        Array.from(dayMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-7)
          .map(([day, val]) => ({ day: day.slice(5), ...val }))
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load live analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const occupancyRate = totalUnits > 0 ? Math.round((bookedUnits / totalUnits) * 100) : 0;
  const maxHourOrders = Math.max(1, ...hourData.map((b) => b.orders));
  const maxDailyRev = Math.max(1, ...dailyData.map((d) => d.revenue));
  const peakHour = hourData.reduce(
    (best, cur) => (cur.orders > best.orders ? cur : best),
    hourData[0] || { hour: 0, label: '12 AM', orders: 0, revenue: 0 }
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-950 border border-zinc-800 p-5 rounded-2xl">
        <div>
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            📊 LIVE BUSINESS GRAPHS &amp; PEAK HEATMAP
          </h4>
          <p className="text-xs text-zinc-400">
            100% real metrics calculated directly from Supabase orders, reservations, and units.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'hours', label: 'Peak Hours (12-Hr)' },
              { id: 'revenue', label: 'Daily Revenue' },
              { id: 'units', label: 'Zone Occupancy' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setChartMode(m.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                chartMode === m.id
                  ? 'bg-amber-500 text-black border-amber-500'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
          <button
            type="button"
            onClick={fetchAnalytics}
            className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
          >
            ↻
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold px-4 py-3 rounded-xl">
          Error: {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-zinc-950 border border-zinc-800 p-4 rounded-2xl">
          <p className="text-[10px] font-mono text-zinc-500 uppercase">Total Orders &amp; Bookings</p>
          <p className="text-lg font-black text-white font-mono">{totalOrders}</p>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 p-4 rounded-2xl">
          <p className="text-[10px] font-mono text-zinc-500 uppercase">Recorded Revenue</p>
          <p className="text-lg font-black text-emerald-400 font-mono">
            KES {totalRevenue.toLocaleString()}
          </p>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 p-4 rounded-2xl">
          <p className="text-[10px] font-mono text-zinc-500 uppercase">Peak Hour</p>
          <p className="text-lg font-black text-amber-400 font-mono">
            {peakHour.orders > 0 ? peakHour.label : 'No Data'}
          </p>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 p-4 rounded-2xl">
          <p className="text-[10px] font-mono text-zinc-500 uppercase">Occupancy</p>
          <p className="text-lg font-black text-white font-mono">{occupancyRate}%</p>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 text-center py-8 font-mono">Loading live database metrics...</p>
      ) : chartMode === 'hours' ? (
        <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
          <h5 className="text-xs font-bold text-white">24-Hour Activity (12-Hour Clock)</h5>
          <div className="grid grid-cols-12 sm:grid-cols-24 gap-1 items-end h-40">
            {hourData.map((b) => {
              const pct = b.orders > 0 ? Math.max(10, Math.round((b.orders / maxHourOrders) * 100)) : 2;
              const isPeak = peakHour.orders > 0 && b.hour === peakHour.hour;
              return (
                <div
                  key={b.hour}
                  className="flex flex-col items-center justify-end h-full gap-1"
                  title={`${b.label}: ${b.orders} orders • KES ${b.revenue.toLocaleString()}`}
                >
                  <div
                    className={`w-full rounded-t transition-all ${
                      isPeak ? 'bg-red-500' : b.orders > 0 ? 'bg-amber-500' : 'bg-zinc-800/70'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-[8px] font-mono text-zinc-500 hidden sm:block">
                    {b.hour % 3 === 0 ? b.label.replace(' ', '') : ''}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-zinc-500 font-mono">
            Hover any bar for exact order count &amp; KES revenue. Red bar = busiest hour.
          </p>
        </div>
      ) : chartMode === 'revenue' ? (
        <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-3">
          <h5 className="text-xs font-bold text-white">Last 7 Active Days — Revenue (KES)</h5>
          {dailyData.length === 0 ? (
            <p className="text-xs text-zinc-500 font-mono py-6 text-center">No dated orders or bookings yet.</p>
          ) : (
            dailyData.map((d) => (
              <div key={d.day} className="space-y-1 text-xs">
                <div className="flex justify-between text-zinc-300 font-mono">
                  <span>{d.day} ({d.count} items)</span>
                  <span className="text-emerald-400 font-bold">KES {d.revenue.toLocaleString()}</span>
                </div>
                <div className="w-full bg-zinc-900 h-2.5 rounded-full overflow-hidden border border-zinc-800">
                  <div
                    className="bg-emerald-500 h-full transition-all"
                    style={{ width: `${Math.round((d.revenue / maxDailyRev) * 100)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-3">
          <h5 className="text-xs font-bold text-white">Live Floor Zone Occupancy</h5>
          <div className="flex justify-between text-xs">
            <span className="text-zinc-400">Total Booked / Occupied Units:</span>
            <span className="font-bold text-amber-400">
              {bookedUnits} of {totalUnits} Units
            </span>
          </div>
          <div className="w-full bg-zinc-900 rounded-full h-3 overflow-hidden border border-zinc-800">
            <div
              className="bg-amber-500 h-full transition-all duration-500"
              style={{ width: `${occupancyRate}%` }}
            />
          </div>
          <p className="text-[10px] text-zinc-500 font-mono text-right">
            {occupancyRate}% Total Capacity Booked
          </p>
        </div>
      )}
    </div>
  );
};