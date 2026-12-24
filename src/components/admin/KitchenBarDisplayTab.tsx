import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

interface Waiter {
  id: number;
  name: string;
  badge: string;
  is_online: boolean;
  is_blocked: boolean;
}

const parseUnitBooked = (unitBooked: string = '') => {
  const match = unitBooked.match(/^(.*?)\s*\[(.*)\]$/);
  if (match) {
    return { table: match[1].trim(), items: match[2].trim() };
  }
  return { table: unitBooked || 'Counter / Walk-in', items: '' };
};

const isCashOrder = (status: string = '') => status.toUpperCase().includes('CASH');

export const KitchenBarDisplayTab: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [waiters, setWaiters] = useState<Waiter[]>([]);
  const [selectedWaiters, setSelectedWaiters] = useState<Record<number, string>>({});
  const [filter, setFilter] = useState<'all' | 'unassigned' | 'cash' | 'completed'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 4000); // Live polling every 4 seconds
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    const [{ data: orderData }, { data: waiterData }] = await Promise.all([
      supabase.from('orders').select('*').order('id', { ascending: false }),
      supabase.from('waiters').select('id, name, badge, is_online, is_blocked').order('is_online', { ascending: false }),
    ]);

    if (orderData) {
      setOrders(orderData);
    }
    if (waiterData) {
      setWaiters((waiterData as Waiter[]).filter((w) => !w.is_blocked));
    }
    setLoading(false);
  };

  const assignWaiterToOrder = async (order: any) => {
    const waiterName = selectedWaiters[order.id];
    if (!waiterName) {
      alert('Please select a waiter to dispatch this order.');
      return;
    }

    const cash = isCashOrder(order.status);
    const amount = Number(order.total_amount || 0).toLocaleString();
    const newStatus = cash
      ? `CASH - Collect KES ${amount} (Dispatched)`
      : 'PAID (M-Pesa) - Dispatched to Waiter';

    await supabase
      .from('orders')
      .update({
        claimed_by: waiterName,
        status: newStatus,
      })
      .eq('id', order.id);

    fetchData();
  };

  const markOrderReady = async (order: any) => {
    const cash = isCashOrder(order.status);
    const newStatus = cash ? 'CASH ON DELIVERY - Ready at Bar' : 'PAID (M-Pesa) - Ready at Bar';

    await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', order.id);

    fetchData();
  };

  const filteredOrders = orders.filter((order) => {
    const isCompleted = order.status === 'Delivered & Completed';
    const isCash = isCashOrder(order.status);
    if (filter === 'unassigned') return !order.claimed_by && !isCompleted;
    if (filter === 'cash') return isCash && !isCompleted;
    if (filter === 'completed') return isCompleted;
    return true;
  });

  const activeCount = orders.filter((o) => o.status !== 'Delivered & Completed').length;
  const unassignedCount = orders.filter((o) => !o.claimed_by && o.status !== 'Delivered & Completed').length;
  const cashPendingCount = orders.filter((o) => isCashOrder(o.status) && o.status !== 'Delivered & Completed').length;

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            🍹 BARTENDER & BAR DISPATCH COMMAND (KDS)
          </h4>
          <p className="text-xs text-zinc-400">
            See paid M-Pesa and Cash-on-Delivery orders live, prepare items, and assign the closest waiter to deliver (and collect cash when needed).
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[10px] font-mono font-bold">
          <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-xl">
            ACTIVE: {activeCount}
          </span>
          <span className="bg-blue-500/10 text-blue-400 border border-blue-500/30 px-3 py-1.5 rounded-xl">
            UNASSIGNED: {unassignedCount}
          </span>
          <span className="bg-red-500/10 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-xl">
            CASH TO COLLECT: {cashPendingCount}
          </span>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All Orders (${orders.length})` },
          { key: 'unassigned', label: `Needs Waiter (${unassignedCount})` },
          { key: 'cash', label: `💵 Cash to Collect (${cashPendingCount})` },
          { key: 'completed', label: 'Delivered & Completed' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              filter === tab.key
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-8">Loading live order queue...</p>
      ) : filteredOrders.length === 0 ? (
        <div className="p-8 bg-zinc-950 border border-zinc-800 rounded-2xl text-center text-xs text-zinc-500 font-mono">
          No orders in this queue.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOrders.map((order) => {
            const isCompleted = order.status === 'Delivered & Completed';
            const cash = isCashOrder(order.status);
            const { table, items } = parseUnitBooked(order.unit_booked);
            const amount = Number(order.total_amount || 0).toLocaleString();

            return (
              <div
                key={order.id}
                className={`p-5 rounded-2xl border space-y-4 transition flex flex-col justify-between ${
                  isCompleted
                    ? 'bg-zinc-950/60 border-zinc-800 opacity-65'
                    : cash
                    ? 'bg-zinc-950 border-red-500/50 shadow-lg shadow-red-500/5 ring-1 ring-red-500/20'
                    : 'bg-zinc-950 border-emerald-500/40 shadow-lg shadow-emerald-500/5 ring-1 ring-emerald-500/20'
                }`}
              >
                <div className="space-y-3">
                  {/* Top row: Ticket + Payment badge */}
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
                      {order.ticket_code}
                    </span>

                    <span
                      className={`text-[10px] font-black uppercase font-mono px-2.5 py-0.5 rounded-lg border ${
                        cash
                          ? 'bg-red-500/20 text-red-400 border-red-500/40'
                          : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                      }`}
                    >
                      {cash ? `💵 CASH — COLLECT KES ${amount}` : `✅ PAID — KES ${amount}`}
                    </span>
                  </div>

                  {/* Table / Destination */}
                  <div>
                    <p className="text-[10px] text-zinc-500 font-mono uppercase">Deliver To Table / Section</p>
                    <h5 className="font-black text-white text-base">{table}</h5>
                  </div>

                  {/* Ordered Items */}
                  {items && (
                    <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-xl text-xs space-y-1">
                      <p className="text-[10px] text-amber-400 font-mono uppercase font-bold">Order Items</p>
                      <p className="text-zinc-200 font-semibold leading-relaxed">{items}</p>
                    </div>
                  )}

                  {/* Customer Info */}
                  <div className="bg-zinc-900/60 p-3 rounded-xl border border-zinc-800/70 text-xs text-zinc-300 space-y-0.5">
                    <p className="font-semibold text-white">Customer: {order.customer_name}</p>
                    <p className="text-[11px] text-zinc-400 font-mono">Phone: {order.phone}</p>
                  </div>

                  {/* Bartender Instruction Callout */}
                  {!isCompleted && (
                    <div
                      className={`p-2.5 rounded-xl text-[11px] font-bold border ${
                        cash
                          ? 'bg-red-500/10 text-red-300 border-red-500/30'
                          : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {cash
                        ? `Tell waiter: Take this to ${table} and COLLECT KES ${amount} cash from customer.`
                        : `Tell waiter: Already PAID via M-Pesa. Just deliver to ${table}.`}
                    </div>
                  )}
                </div>

                {/* Actions: Assign Waiter / Status */}
                <div className="space-y-3 pt-3 border-t border-zinc-900">
                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-zinc-500">Status:</span>
                    <span
                      className={`font-bold px-2 py-0.5 rounded ${
                        isCompleted
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : order.claimed_by
                          ? 'bg-blue-500/20 text-blue-400'
                          : 'bg-amber-500/20 text-amber-400'
                      }`}
                    >
                      {order.claimed_by && !isCompleted
                        ? `Assigned → ${order.claimed_by}`
                        : order.status || 'PREPARING'}
                    </span>
                  </div>

                  {!isCompleted && (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <select
                          value={selectedWaiters[order.id] ?? order.claimed_by ?? ''}
                          onChange={(e) =>
                            setSelectedWaiters((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                        >
                          <option value="">Select closest waiter...</option>
                          {waiters.map((w) => (
                            <option key={w.id} value={w.name}>
                              {w.is_online ? '🟢' : '⚪'} {w.name} ({w.badge})
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => assignWaiterToOrder(order)}
                          className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-3 py-2 rounded-xl text-xs whitespace-nowrap transition"
                        >
                          Dispatch
                        </button>
                      </div>

                      {!order.status?.includes('Ready at Bar') && !order.claimed_by && (
                        <button
                          onClick={() => markOrderReady(order)}
                          className="w-full bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 font-bold py-1.5 rounded-xl text-[11px] transition"
                        >
                          ✓ Mark Drinks/Food Ready at Bar
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};