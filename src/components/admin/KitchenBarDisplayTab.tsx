import React, { useState, useEffect, useCallback } from 'react';
import { adminFetchTable, adminUpdate, adminDelete } from '../../utils/adminApi';
import {
  getPaymentKind,
  isCompletedStatus,
  isNoShowStatus,
  parseUnitBooked,
  splitOrderItems,
} from './kds/kdsUtils';
import { KdsOrderCard, type KdsWaiter } from './kds/KdsOrderCard';

interface KdsMenuItem {
  id: number;
  name: string;
  station?: 'bar' | 'kitchen' | string;
  is_available?: boolean;
}

interface KitchenBarDisplayTabProps {
  sessionToken?: string;
  onAuthExpired?: () => void;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export const KitchenBarDisplayTab: React.FC<KitchenBarDisplayTabProps> = ({
  sessionToken,
  onAuthExpired,
}) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [waiters, setWaiters] = useState<KdsWaiter[]>([]);
  const [menuItems, setMenuItems] = useState<KdsMenuItem[]>([]);
  const [stationMap, setStationMap] = useState<Record<string, 'bar' | 'kitchen'>>({});
  const [selectedWaiters, setSelectedWaiters] = useState<Record<number, string>>({});
  const [filter, setFilter] = useState<'all' | 'unassigned' | 'cash' | 'completed'>('all');
  const [station, setStation] = useState<'all' | 'bar' | 'kitchen'>('all');
  const [show86Panel, setShow86Panel] = useState(false);
  const [stockSearch, setStockSearch] = useState('');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [voidTarget, setVoidTarget] = useState<any | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidSaving, setVoidSaving] = useState(false);

  const flash = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const applyMenuItems = (menuData: any[]) => {
    setMenuItems(menuData as KdsMenuItem[]);
    const map: Record<string, 'bar' | 'kitchen'> = {};
    menuData.forEach((m: any) => {
      if (m?.name && (m.station === 'bar' || m.station === 'kitchen')) {
        map[String(m.name).trim().toLowerCase()] = m.station;
      }
    });
    setStationMap(map);
  };

  const fetchData = useCallback(async () => {
    if (sessionToken) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/staff/kds-data`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (res.status === 401) {
          onAuthExpired?.();
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          flash('err', json?.error || 'Could not load KDS queue.');
          setLoading(false);
          return;
        }
        if (Array.isArray(json?.orders)) setOrders(json.orders);
        if (Array.isArray(json?.waiters)) {
          setWaiters((json.waiters as KdsWaiter[]).filter((w) => !w.is_blocked));
        }
        if (Array.isArray(json?.menu_items)) applyMenuItems(json.menu_items);
      } catch {
        flash('err', 'Server offline while loading KDS queue.');
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const [orderData, waiterData, menuData] = await Promise.all([
        adminFetchTable<any>('orders', { order: 'id.desc', limit: 150 }),
        adminFetchTable<KdsWaiter>('waiters', {
          select: 'id,name,badge,is_online,is_blocked',
          order: 'is_online.desc',
        }),
        adminFetchTable<KdsMenuItem>('menu_items', {
          select: 'id,name,station,is_available',
          order: 'name.asc',
        }),
      ]);

      setOrders(orderData);
      setWaiters(waiterData.filter((w) => !w.is_blocked));
      applyMenuItems(menuData);
    } catch (err: any) {
      flash('err', err?.message || 'Could not load KDS queue.');
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onAuthExpired, flash]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => {
      if (!document.hidden) fetchData();
    }, 4000);
    const onVisibility = () => {
      if (!document.hidden) fetchData();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchData]);

  const handleToggle86 = async (item: KdsMenuItem) => {
    const nextAvailable = !item.is_available;
    setTogglingId(item.id);
    try {
      if (sessionToken) {
        const res = await fetch(
          `${API_BASE_URL}/api/staff/menu-items/${encodeURIComponent(item.id)}/availability`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${sessionToken}`,
            },
            body: JSON.stringify({ is_available: nextAvailable }),
          }
        );
        if (res.status === 401) {
          onAuthExpired?.();
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || 'Could not update item availability.');
      } else {
        await adminUpdate('menu_items', item.id, { is_available: nextAvailable });
      }
      setMenuItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, is_available: nextAvailable } : m))
      );
      flash('ok', `${item.name} marked ${nextAvailable ? 'BACK IN STOCK' : '86 / SOLD OUT'}.`);
    } catch (err: any) {
      flash('err', err?.message || 'Could not update item availability.');
    } finally {
      setTogglingId(null);
    }
  };

  const updateOrderRecord = async (orderId: number, updates: Record<string, any>) => {
    if (sessionToken) {
      const res = await fetch(`${API_BASE_URL}/api/staff/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(updates),
      });
      if (res.status === 401) {
        onAuthExpired?.();
        return false;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not update order.');
      return true;
    }
    await adminUpdate('orders', orderId, updates);
    return true;
  };

  const assignWaiterToOrder = async (order: any) => {
    const waiterName = selectedWaiters[order.id];
    if (!waiterName) return flash('err', 'Please select a waiter to dispatch this order.');

    const payment = getPaymentKind(order);
    const amount = Number(order.total_amount || 0).toLocaleString();
    const newStatus =
      payment === 'cash'
        ? `CASH - Collect KES ${amount} (Dispatched)`
        : payment === 'card'
        ? 'CARD (PDQ) - Dispatched to Waiter'
        : 'PAID (M-Pesa) - Dispatched to Waiter';

    try {
      const ok = await updateOrderRecord(order.id, { claimed_by: waiterName, status: newStatus });
      if (!ok) return;
      flash('ok', `Dispatched ${order.ticket_code} to ${waiterName}.`);
      fetchData();
    } catch (err: any) {
      flash('err', err?.message || 'Could not dispatch order.');
    }
  };

  const markOrderReady = async (order: any) => {
    const payment = getPaymentKind(order);
    const newStatus =
      payment === 'cash'
        ? 'CASH ON DELIVERY - Ready at Bar'
        : payment === 'card'
        ? 'CARD (PDQ) - Ready at Bar'
        : 'PAID (M-Pesa) - Ready at Bar';

    try {
      const ok = await updateOrderRecord(order.id, { status: newStatus });
      if (!ok) return;
      fetchData();
    } catch (err: any) {
      flash('err', err?.message || 'Could not mark order ready.');
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    if (sessionToken) {
      flash('err', 'Only a Manager can permanently void an order.');
      setVoidTarget(null);
      setVoidReason('');
      return;
    }
    setVoidSaving(true);
    try {
      await adminDelete('orders', voidTarget.id, voidReason.trim());
      flash('ok', `Voided order ${voidTarget.ticket_code} (logged to Audit Logs).`);
      setVoidTarget(null);
      setVoidReason('');
      fetchData();
    } catch (err: any) {
      flash('err', err?.message || 'Failed to void order.');
    } finally {
      setVoidSaving(false);
    }
  };

  const filteredOrders = orders.filter((order) => {
    const completed = isCompletedStatus(order.status);
    const noShow = isNoShowStatus(order.status);
    const payment = getPaymentKind(order);
    if (filter === 'unassigned' && (order.claimed_by || completed || noShow)) return false;
    if (filter === 'cash' && (payment !== 'cash' || completed || noShow)) return false;
    if (filter === 'completed' && !completed) return false;

    if (station !== 'all') {
      const { items } = parseUnitBooked(order.unit_booked);
      const { kitchen, bar } = splitOrderItems(items, stationMap);
      if (station === 'kitchen' && kitchen.length === 0) return false;
      if (station === 'bar' && bar.length === 0 && kitchen.length > 0) return false;
    }
    return true;
  });

  const soldOutCount = menuItems.filter((m) => m.is_available === false).length;
  const visibleMenuItems = menuItems.filter((m) => {
    if (station !== 'all' && m.station && m.station !== station) return false;
    const q = stockSearch.trim().toLowerCase();
    return !q || String(m.name || '').toLowerCase().includes(q);
  });

  const activeCount = orders.filter((o) => !isCompletedStatus(o.status) && !isNoShowStatus(o.status)).length;
  const unassignedCount = orders.filter((o) => !o.claimed_by && !isCompletedStatus(o.status) && !isNoShowStatus(o.status)).length;
  const cashPendingCount = orders.filter((o) => getPaymentKind(o) === 'cash' && !isCompletedStatus(o.status) && !isNoShowStatus(o.status)).length;

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">BARTENDER &amp; KITCHEN DISPATCH COMMAND (KDS)</h4>
          <p className="text-xs text-zinc-400">Split orders by Bar vs. Kitchen station, print 80mm thermal KOT tickets, toggle sold-out items, dispatch waiters, or void test orders.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-[10px] font-mono font-bold">
          <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-xl">ACTIVE: {activeCount}</span>
          <span className="bg-blue-500/10 text-blue-400 border border-blue-500/30 px-3 py-1.5 rounded-xl">UNASSIGNED: {unassignedCount}</span>
          <span className="bg-red-500/10 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-xl">CASH TO COLLECT: {cashPendingCount}</span>
          <button
            type="button"
            onClick={() => setShow86Panel((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border transition ${
              show86Panel || soldOutCount > 0
                ? 'bg-red-500/20 text-red-300 border-red-500/50'
                : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-amber-500/40'
            }`}
          >
            86 / OUT OF STOCK ({soldOutCount})
          </button>
        </div>
      </div>

      {show86Panel && (
        <div className="bg-zinc-950 border border-amber-500/30 p-5 rounded-2xl space-y-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h5 className="text-xs font-bold text-amber-400 uppercase tracking-wider">Instant 86 / Sold-Out Toggle</h5>
              <p className="text-[11px] text-zinc-400">One tap hides or restores an item on the customer menu immediately.</p>
            </div>
            <input
              type="text"
              placeholder="Search drink or dish..."
              value={stockSearch}
              onChange={(e) => setStockSearch(e.target.value)}
              className="w-full sm:w-56 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
            {visibleMenuItems.map((item) => {
              const available = item.is_available !== false;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={togglingId === item.id}
                  onClick={() => handleToggle86(item)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition disabled:opacity-50 ${
                    available
                      ? 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:border-red-500/40'
                      : 'bg-red-500/15 border-red-500/40 text-red-300'
                  }`}
                >
                  <span className="truncate font-semibold">{item.name}</span>
                  <span className={`text-[10px] font-mono font-black shrink-0 ${available ? 'text-emerald-400' : 'text-red-400'}`}>
                    {available ? 'IN' : '86'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {notice && (
        <div className={`text-xs font-semibold px-4 py-3 rounded-xl border ${notice.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300' : 'bg-red-500/10 border-red-500/40 text-red-300'}`}>
          {notice.text}
        </div>
      )}

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: `All Orders (${orders.length})` },
            { key: 'unassigned', label: `Needs Waiter (${unassignedCount})` },
            { key: 'cash', label: `Cash to Collect (${cashPendingCount})` },
            { key: 'completed', label: 'Delivered & Completed' },
          ].map((tab) => (
            <button key={tab.key} onClick={() => setFilter(tab.key as any)} className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${filter === tab.key ? 'bg-amber-500 text-black' : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'}`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 bg-zinc-950 border border-zinc-800 p-1 rounded-xl">
          {[
            { key: 'all', label: 'All Stations' },
            { key: 'bar', label: 'Bar / Drinks' },
            { key: 'kitchen', label: 'Kitchen / Food' },
          ].map((s) => (
            <button key={s.key} type="button" onClick={() => setStation(s.key as any)} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${station === s.key ? 'bg-zinc-800 text-amber-400 border border-amber-500/30' : 'text-zinc-400 hover:text-white'}`}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-8">Loading live order queue...</p>
      ) : filteredOrders.length === 0 ? (
        <div className="p-8 bg-zinc-950 border border-zinc-800 rounded-2xl text-center text-xs text-zinc-500 font-mono">No orders in this queue.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOrders.map((order) => (
            <KdsOrderCard
              key={order.id}
              order={order}
              waiters={waiters}
              station={station}
              stationMap={stationMap}
              selectedWaiter={selectedWaiters[order.id] ?? order.claimed_by ?? ''}
              onSelectWaiter={(id, name) => setSelectedWaiters((prev) => ({ ...prev, [id]: name }))}
              onDispatch={assignWaiterToOrder}
              onMarkReady={markOrderReady}
              onVoid={(target) => {
                if (sessionToken) {
                  flash('err', 'Only a Manager can permanently void an order.');
                  return;
                }
                setVoidTarget(target);
                setVoidReason('');
              }}
            />
          ))}
        </div>
      )}

      {voidTarget && !sessionToken && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleConfirmVoid} className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div>
              <h5 className="text-sm font-bold text-white">Void Order {voidTarget.ticket_code}</h5>
              <p className="text-[11px] text-zinc-400 mt-1">This permanently deletes the order and logs the reason in Audit Logs.</p>
            </div>
            <input type="text" autoFocus placeholder="Reason (e.g. Test order, duplicate, cancelled)" value={voidReason} onChange={(e) => setVoidReason(e.target.value)} className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-red-500" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setVoidTarget(null); setVoidReason(''); }} className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-zinc-300 hover:bg-zinc-800">Cancel</button>
              <button type="submit" disabled={voidSaving || !voidReason.trim()} className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white disabled:opacity-40">{voidSaving ? 'Voiding...' : 'Confirm Void'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};