import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { adminUpdate, adminDelete } from '../../utils/adminApi';

interface Waiter {
  id: number;
  name: string;
  badge: string;
  is_online: boolean;
  is_blocked: boolean;
}

type PaymentKind = 'cash' | 'card' | 'mpesa';

const KITCHEN_KEYWORDS = [
  'nyama', 'choma', 'chicken', 'beef', 'pork', 'mutton', 'goat', 'fish', 'tilapia',
  'fries', 'chips', 'ugali', 'rice', 'pilau', 'biryani', 'burger', 'pizza', 'wings',
  'sausage', 'smokie', 'mutura', 'samosa', 'kebab', 'steak', 'platter', 'food',
  'salad', 'soup', 'mbuzi', 'kuku', 'samaki', 'chapati', 'naan', 'sandwich', 'wrap',
  'breakfast', 'egg', 'omelette', 'pancake', 'snack', 'biting', 'bite', 'grill',
];

const parseUnitBooked = (unitBooked: string = '') => {
  const cashChangeMatch = unitBooked.match(/\[CASH:[^\]]+\]/i);
  const cashChangeNote = cashChangeMatch ? cashChangeMatch[0].replace(/^[|]$/g, '').trim() : '';
  const cleaned = unitBooked.replace(/\s*\[CASH:[^\]]+\]/gi, '').trim();

  const match = cleaned.match(/^(.*?)\s*\[(.*)\]$/);
  if (match) return { table: match[1].trim(), items: match[2].trim(), cashChangeNote };
  return { table: cleaned || 'Counter / Walk-in', items: '', cashChangeNote };
};

const getPaymentKind = (order: any): PaymentKind => {
  const method = String(order?.payment_method || '').toUpperCase();
  const status = String(order?.status || '').toUpperCase();
  const desc = String(order?.unit_booked || '').toUpperCase();

  if (method.includes('CARD') || method.includes('PDQ') || status.includes('CARD') || status.includes('PDQ')) {
    return 'card';
  }
  if (method.includes('CASH') || status.includes('CASH') || desc.includes('[CASH:')) {
    return 'cash';
  }
  return 'mpesa';
};

const isCompletedStatus = (status: string = '') => {
  const up = status.toUpperCase();
  return up.includes('DELIVERED') || up.includes('COMPLETED');
};

const isNoShowStatus = (status: string = '') => status.toUpperCase().includes('NO-SHOW');

const splitOrderItems = (itemsText: string, stationMap: Record<string, 'bar' | 'kitchen'>) => {
  const rawParts = itemsText
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  const kitchen: string[] = [];
  const bar: string[] = [];

  rawParts.forEach((part) => {
    const cleanName = part.replace(/^\d+x\s+/i, '').trim().toLowerCase();
    const explicitStation = stationMap[cleanName];

    if (explicitStation === 'kitchen') {
      kitchen.push(part);
    } else if (explicitStation === 'bar') {
      bar.push(part);
    } else {
      const isKitchen = KITCHEN_KEYWORDS.some((kw) => cleanName.includes(kw));
      if (isKitchen) kitchen.push(part);
      else bar.push(part);
    }
  });

  return { kitchen, bar };
};

const printThermalKot = (
  order: any,
  station: 'ALL' | 'BAR' | 'KITCHEN',
  stationMap: Record<string, 'bar' | 'kitchen'>
) => {
  const { table, items, cashChangeNote } = parseUnitBooked(order.unit_booked);
  const { kitchen, bar } = splitOrderItems(items, stationMap);
  const payment = getPaymentKind(order);
  const amount = Number(order.total_amount || 0).toLocaleString();

  const chosenItems =
    station === 'BAR' ? bar : station === 'KITCHEN' ? kitchen : [...kitchen, ...bar];
  const displayItems = chosenItems.length > 0 ? chosenItems : [items || table];

  const paymentBoxText =
    payment === 'cash'
      ? `CASH ON DELIVERY - COLLECT KES ${amount}${cashChangeNote ? `<br/><small>${cashChangeNote}</small>` : ''}`
      : payment === 'card'
      ? `CARD (PDQ) - KES ${amount}`
      : `PAID M-PESA - KES ${amount}`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>KOT ${order.ticket_code}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; width: 72mm; margin: 0 auto; color: #000; font-size: 12px; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .lg { font-size: 16px; }
    .line { border-top: 1px dashed #000; margin: 8px 0; }
    ul { padding-left: 16px; margin: 6px 0; }
    li { margin: 4px 0; font-size: 13px; font-weight: bold; }
    .box { border: 2px solid #000; padding: 6px; text-align: center; font-weight: bold; margin: 8px 0; }
  </style>
</head>
<body>
  <div class="center bold lg">RAPID LOUNGE VOI</div>
  <div class="center bold">${station === 'ALL' ? 'ORDER TICKET (KOT)' : `${station} STATION KOT`}</div>
  <div class="line"></div>
  <div><strong>Ticket:</strong> ${order.ticket_code || '-'}</div>
  <div><strong>Table:</strong> ${table}</div>
  <div><strong>Guest:</strong> ${order.customer_name || 'Walk-in'}</div>
  <div><strong>Time:</strong> ${new Date().toLocaleString()}</div>
  ${order.claimed_by ? `<div><strong>Waiter:</strong> ${order.claimed_by}</div>` : ''} <div class="line"></div> <div class="bold">ITEMS:</div> <ul>${displayItems.map((i) => `<li>${i}</li>`).join('')}</ul>
  <div class="line"></div>
  <div class="box">${paymentBoxText}</div>
  <div class="center" style="margin-top: 10px; font-size: 10px;">--- END OF TICKET ---</div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=360,height=600');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 250);
};

export const KitchenBarDisplayTab: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [waiters, setWaiters] = useState<Waiter[]>([]);
  const [stationMap, setStationMap] = useState<Record<string, 'bar' | 'kitchen'>>({});
  const [selectedWaiters, setSelectedWaiters] = useState<Record<number, string>>({});
  const [filter, setFilter] = useState<'all' | 'unassigned' | 'cash' | 'completed'>('all');
  const [station, setStation] = useState<'all' | 'bar' | 'kitchen'>('all');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [voidTarget, setVoidTarget] = useState<any | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidSaving, setVoidSaving] = useState(false);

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
  }, []);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const fetchData = async () => {
    const [{ data: orderData }, { data: waiterData }, { data: menuData }] = await Promise.all([
      supabase.from('orders').select('*').order('id', { ascending: false }),
      supabase
        .from('waiters')
        .select('id, name, badge, is_online, is_blocked')
        .order('is_online', { ascending: false }),
      supabase.from('menu_items').select('name, station'),
    ]);

    if (orderData) setOrders(orderData);
    if (waiterData) setWaiters((waiterData as Waiter[]).filter((w) => !w.is_blocked));
    if (menuData) {
      const map: Record<string, 'bar' | 'kitchen'> = {};
      menuData.forEach((m: any) => {
        if (m?.name && (m.station === 'bar' || m.station === 'kitchen')) {
          map[String(m.name).trim().toLowerCase()] = m.station;
        }
      });
      setStationMap(map);
    }
    setLoading(false);
  };

  const assignWaiterToOrder = async (order: any) => {
    const waiterName = selectedWaiters[order.id];
    if (!waiterName) {
      flash('err', 'Please select a waiter to dispatch this order.');
      return;
    }

    const payment = getPaymentKind(order);
    const amount = Number(order.total_amount || 0).toLocaleString();
    const newStatus =
      payment === 'cash'
        ? `CASH - Collect KES ${amount} (Dispatched)`
        : payment === 'card'
        ? 'CARD (PDQ) - Dispatched to Waiter'
        : 'PAID (M-Pesa) - Dispatched to Waiter';

    try {
      await adminUpdate('orders', order.id, { claimed_by: waiterName, status: newStatus });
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
      await adminUpdate('orders', order.id, { status: newStatus });
      fetchData();
    } catch (err: any) {
      flash('err', err?.message || 'Could not mark order ready.');
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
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

  const activeCount = orders.filter(
    (o) => !isCompletedStatus(o.status) && !isNoShowStatus(o.status)
  ).length;
  const unassignedCount = orders.filter(
    (o) => !o.claimed_by && !isCompletedStatus(o.status) && !isNoShowStatus(o.status)
  ).length;
  const cashPendingCount = orders.filter(
    (o) =>
      getPaymentKind(o) === 'cash' &&
      !isCompletedStatus(o.status) &&
      !isNoShowStatus(o.status)
  ).length;

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            BARTENDER &amp; KITCHEN DISPATCH COMMAND (KDS)
          </h4>
          <p className="text-xs text-zinc-400">
            Split orders by Bar vs. Kitchen station, print 80mm thermal KOT tickets, dispatch waiters, or void test orders.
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

      {notice && (
        <div
          className={`text-xs font-semibold px-4 py-3 rounded-xl border ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
              : 'bg-red-500/10 border-red-500/40 text-red-300'
          }`}
        >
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

        <div className="flex flex-wrap gap-1.5 bg-zinc-950 border border-zinc-800 p-1 rounded-xl">
          {[
            { key: 'all', label: 'All Stations' },
            { key: 'bar', label: 'Bar / Drinks' },
            { key: 'kitchen', label: 'Kitchen / Food' },
          ].map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setStation(s.key as any)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                station === s.key
                  ? 'bg-zinc-800 text-amber-400 border border-amber-500/30'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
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
            const isCompleted = isCompletedStatus(order.status);
            const isNoShow = isNoShowStatus(order.status);
            const payment = getPaymentKind(order);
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
              payment === 'cash'
                ? `CASH ${amount}`
                : payment === 'card'
                ? `CARD ${amount}`
                : `PAID ${amount}`;

            return (
              <div
                key={order.id}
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
                    <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
                      {order.ticket_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-black uppercase font-mono px-2 py-0.5 rounded-lg border ${badgeClass}`}
                      >
                        {badgeText}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          printThermalKot(
                            order,
                            station === 'all' ? 'ALL' : (station.toUpperCase() as 'BAR' | 'KITCHEN'),
                            stationMap
                          )
                        }
                        className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 transition"
                        title="Print 80mm thermal KOT ticket"
                      >
                        KOT
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTarget(order);
                          setVoidReason('');
                        }}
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
                    <div
                      className={`p-2.5 rounded-xl text-[11px] font-bold border ${
                        payment === 'cash'
                          ? 'bg-red-500/10 text-red-300 border-red-500/30'
                          : payment === 'card'
                          ? 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                          : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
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
                    <span
                      className={`font-bold px-2 py-0.5 rounded ${
                        isNoShow
                          ? 'bg-red-500/20 text-red-400'
                          : isCompleted
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : order.claimed_by
                          ? 'bg-blue-500/20 text-blue-400'
                          : 'bg-amber-500/20 text-amber-400'
                      }`}
                    >
                      {order.claimed_by && !isCompleted && !isNoShow
                        ? `Assigned ${order.claimed_by}`
                        : order.status || 'PREPARING'}
                    </span>
                  </div>

                  {!isCompleted && !isNoShow && (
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
                              {w.is_online ? '🟢 ' : ''}{w.name} ({w.badge})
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
                          className="w-full bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 py-1.5 rounded-xl text-[11px] font-bold transition"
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

      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmVoid}
            className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h5 className="text-sm font-bold text-white">Void Order {voidTarget.ticket_code}</h5>
              <p className="text-[11px] text-zinc-400 mt-1">
                This permanently deletes the order and logs the reason in Audit Logs.
              </p>
            </div>
            <input
              type="text"
              autoFocus
              placeholder="Reason (e.g. Test order, duplicate, cancelled)"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setVoidTarget(null);
                  setVoidReason('');
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={voidSaving || !voidReason.trim()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white disabled:opacity-40"
              >
                {voidSaving ? 'Voiding...' : 'Confirm Void'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};