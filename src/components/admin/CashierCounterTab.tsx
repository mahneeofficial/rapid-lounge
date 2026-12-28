import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import { adminInsert, adminDelete } from '../../utils/adminApi';
import {
  getOrderPaymentKind,
  isCashOrder,
  findFlaggedPhone,
  type BlockedPhone,
} from './cashier/cashierUtils';
import { CashierOrderRow } from './cashier/CashierOrderRow';

const DRAWER_STORAGE_KEY = 'rl_cashier_drawer_today';

const loadDrawerState = () => {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem(DRAWER_STORAGE_KEY);
    if (!raw) return { openingFloat: '', pettyCash: '', countedCash: '' };
    const parsed = JSON.parse(raw);
    if (parsed?.date !== today) return { openingFloat: '', pettyCash: '', countedCash: '' };
    return {
      openingFloat: String(parsed.openingFloat ?? ''),
      pettyCash: String(parsed.pettyCash ?? ''),
      countedCash: String(parsed.countedCash ?? ''),
    };
  } catch {
    return { openingFloat: '', pettyCash: '', countedCash: '' };
  }
};

export const CashierCounterTab: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [handoverMap, setHandoverMap] = useState<Record<number, number>>({});
  const [blockedPhones, setBlockedPhones] = useState<BlockedPhone[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'received' | 'flagged'>('all');

  const initialDrawer = useMemo(() => loadDrawerState(), []);
  const [openingFloat, setOpeningFloat] = useState(initialDrawer.openingFloat);
  const [pettyCash, setPettyCash] = useState(initialDrawer.pettyCash);
  const [countedCash, setCountedCash] = useState(initialDrawer.countedCash);

  const handedOverIds = useMemo(() => Object.keys(handoverMap).map(Number), [handoverMap]);

  useEffect(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      localStorage.setItem(
        DRAWER_STORAGE_KEY,
        JSON.stringify({ date: today, openingFloat, pettyCash, countedCash })
      );
    } catch {
      // Ignore storage errors
    }
  }, [openingFloat, pettyCash, countedCash]);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(() => {
      if (!document.hidden) fetchAll();
    }, 4000);
    const onVisibility = () => {
      if (!document.hidden) fetchAll();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const fetchAll = async () => {
    const [{ data: orderData }, { data: handoverData }, { data: blockedData }] =
      await Promise.all([
        supabase.from('orders').select('*').order('id', { ascending: false }),
        supabase.from('cash_handovers').select('id, order_id'),
        supabase.from('blocked_phones').select('id, phone, reason'),
      ]);

    if (orderData) setOrders(orderData);
    if (handoverData) {
      const map: Record<number, number> = {};
      handoverData.forEach((row: any) => {
        if (row.order_id !== undefined && row.id !== undefined) {
          map[Number(row.order_id)] = Number(row.id);
        }
      });
      setHandoverMap(map);
    }
    if (blockedData) setBlockedPhones(blockedData as BlockedPhone[]);
    setLoading(false);
  };

  const toggleHandover = async (orderId: number) => {
    setErrorMsg('');
    try {
      const existingHandoverId = handoverMap[orderId];
      if (existingHandoverId !== undefined) {
        await adminDelete('cash_handovers', existingHandoverId);
        setHandoverMap((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      } else {
        const inserted = await adminInsert<any>('cash_handovers', {
          order_id: orderId,
          received_at: new Date().toISOString(),
        });
        const row = Array.isArray(inserted) ? inserted[0] : inserted;
        if (row?.id !== undefined) {
          setHandoverMap((prev) => ({ ...prev, [orderId]: Number(row.id) }));
        } else {
          fetchAll();
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update cash handover.');
    }
  };

  const settleAllForWaiter = async (waiterName: string) => {
    setErrorMsg('');
    const pendingForWaiter = orders.filter(
      (o) =>
        isCashOrder(o) &&
        (o.claimed_by || 'Unassigned') === waiterName &&
        handoverMap[Number(o.id)] === undefined
    );
    if (pendingForWaiter.length === 0) return;

    const payload = pendingForWaiter.map((o) => ({
      order_id: Number(o.id),
      received_at: new Date().toISOString(),
    }));

    try {
      const inserted = await adminInsert<any>('cash_handovers', payload);
      const rows = Array.isArray(inserted) ? inserted : inserted ? [inserted] : [];
      if (rows.length > 0) {
        setHandoverMap((prev) => {
          const next = { ...prev };
          rows.forEach((r: any) => {
            if (r.order_id !== undefined && r.id !== undefined) {
              next[Number(r.order_id)] = Number(r.id);
            }
          });
          return next;
        });
      } else {
        fetchAll();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not settle waiter cash handovers.');
    }
  };

  const summary = useMemo(() => {
    let mpesaTotal = 0;
    let cardTotal = 0;
    let cashTotal = 0;
    let cashCollectedAtTill = 0;
    let cashOutstanding = 0;
    let flaggedCount = 0;
    const byWaiter: Record<string, number> = {};

    orders.forEach((o) => {
      const amt = Number(o.total_amount || 0);
      const kind = getOrderPaymentKind(o);
      if (kind === 'excluded') return;

      if (kind === 'cash') {
        cashTotal += amt;
        if (findFlaggedPhone(o.phone, blockedPhones)) flaggedCount++;
        if (handedOverIds.includes(Number(o.id))) {
          cashCollectedAtTill += amt;
        } else {
          cashOutstanding += amt;
          const waiter = o.claimed_by || 'Unassigned';
          byWaiter[waiter] = (byWaiter[waiter] || 0) + amt;
        }
      } else if (kind === 'card') {
        cardTotal += amt;
      } else {
        mpesaTotal += amt;
      }
    });

    const floatVal = Math.max(0, Number(openingFloat) || 0);
    const pettyVal = Math.max(0, Number(pettyCash) || 0);
    const expectedDrawer = floatVal + cashCollectedAtTill - pettyVal;
    const hasCounted = countedCash.trim() !== '';
    const actualDrawer = hasCounted ? Number(countedCash) || 0 : 0;
    const variance = hasCounted ? actualDrawer - expectedDrawer : 0;

    return {
      mpesaTotal,
      cardTotal,
      cashTotal,
      cashCollectedAtTill,
      cashOutstanding,
      flaggedCount,
      grandTotal: mpesaTotal + cardTotal + cashTotal,
      byWaiter,
      floatVal,
      pettyVal,
      expectedDrawer,
      hasCounted,
      actualDrawer,
      variance,
    };
  }, [orders, handedOverIds, blockedPhones, openingFloat, pettyCash, countedCash]);

  const handleExportCSV = () => {
    const cashOrdersList = orders.filter((o) => isCashOrder(o));
    const headers = [
      'Ticket Code',
      'Customer',
      'Phone',
      'Waiter',
      'Items/Table',
      'Amount (KES)',
      'Cash Handed Over',
      'Flagged',
    ];
    const rows = cashOrdersList.map((o) => [
      o.ticket_code,
      `"${String(o.customer_name || '').replace(/"/g, '""')}"`,
      o.phone || '',
      `"${o.claimed_by || 'Unassigned'}"`,
      `"${String(o.unit_booked || '').replace(/"/g, '""')}"`,
      o.total_amount || 0,
      handedOverIds.includes(Number(o.id)) ? 'Yes' : 'No',
      findFlaggedPhone(o.phone, blockedPhones) ? 'YES' : 'No',
    ]);

    const footer = [
      '',
      `Opening Float (KES),${summary.floatVal}`,
      `Cash Collected at Till (KES),${summary.cashCollectedAtTill}`,
      `Petty Cash Out (KES),${summary.pettyVal}`,
      `Expected Drawer Cash (KES),${summary.expectedDrawer}`,
      `Actual Cash Counted (KES),${summary.hasCounted ? summary.actualDrawer : 'Not entered'}`,
      `Drawer Variance (KES),${summary.hasCounted ? summary.variance : 'N/A'}`,
      `Card (PDQ) Total (KES),${summary.cardTotal}`,
      `M-Pesa Total (KES),${summary.mpesaTotal}`,
      `Grand Shift Revenue (KES),${summary.grandTotal}`,
    ];

    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(',')), ...footer].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `Rapid_Lounge_Cashier_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const cashOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders
      .filter((o) => isCashOrder(o))
      .filter((o) => {
        const received = handedOverIds.includes(Number(o.id));
        const flagged = Boolean(findFlaggedPhone(o.phone, blockedPhones));
        if (filterMode === 'pending' && received) return false;
        if (filterMode === 'received' && !received) return false;
        if (filterMode === 'flagged' && !flagged) return false;
        if (!q) return true;
        return (
          String(o.ticket_code || '').toLowerCase().includes(q) ||
          String(o.customer_name || '').toLowerCase().includes(q) ||
          String(o.phone || '').toLowerCase().includes(q) ||
          String(o.claimed_by || '').toLowerCase().includes(q)
        );
      });
  }, [orders, handedOverIds, blockedPhones, searchQuery, filterMode]);

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              💵 Cashier &amp; Counter Cash-Handover Desk (Supabase Synced)
            </h4>
            <p className="text-xs text-zinc-400 mt-1">
              Track M-Pesa Till 1815773, Card (PDQ), and Cash collected by waiters, with drawer float &amp; variance tracking.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/40 font-bold px-3 py-2 rounded-xl text-xs"
            >
              ⬇️ Export CSV
            </button>
            <button
              onClick={fetchAll}
              className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold px-3.5 py-2 rounded-xl text-xs"
            >
              ↻ Refresh Totals
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold p-3 rounded-xl">
            Error: {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-emerald-400 font-mono uppercase">M-Pesa Sales</p>
            <p className="text-base font-black text-emerald-300 font-mono mt-0.5">
              KES {summary.mpesaTotal.toLocaleString()}
            </p>
          </div>
          <div className="bg-sky-500/10 border border-sky-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-sky-400 font-mono uppercase">Card (PDQ)</p>
            <p className="text-base font-black text-sky-300 font-mono mt-0.5">
              KES {summary.cardTotal.toLocaleString()}
            </p>
          </div>
          <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-amber-400 font-mono uppercase">Total Cash Orders</p>
            <p className="text-base font-black text-amber-300 font-mono mt-0.5">
              KES {summary.cashTotal.toLocaleString()}
            </p>
          </div>
          <div className="bg-red-500/10 border border-red-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-red-400 font-mono uppercase">Waiters Still Owe</p>
            <p className="text-base font-black text-red-300 font-mono mt-0.5">
              KES {summary.cashOutstanding.toLocaleString()}
            </p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl col-span-2 lg:col-span-1">
            <p className="text-[10px] text-zinc-400 font-mono uppercase">Total Shift Revenue</p>
            <p className="text-base font-black text-white font-mono mt-0.5">
              KES {summary.grandTotal.toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Shift Drawer Float & Variance Reconciliation */}
      <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <h5 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            🧮 Shift Drawer Float &amp; Variance Check
          </h5>
          <span className="text-[10px] font-mono text-zinc-500">
            Expected Drawer = Opening Float + Cash Handed Over − Petty Cash
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[10px] font-mono text-zinc-400 uppercase">Opening Float</span>
            <input
              type="number"
              min="0"
              placeholder="0"
              value={openingFloat}
              onChange={(e) => setOpeningFloat(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono text-zinc-400 uppercase">Petty Cash Out</span>
            <input
              type="number"
              min="0"
              placeholder="0"
              value={pettyCash}
              onChange={(e) => setPettyCash(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] font-mono text-zinc-400 uppercase">Actual Cash Counted</span>
            <input
              type="number"
              min="0"
              placeholder="Enter count..."
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              className="w-full bg-zinc-900 border border-amber-500/40 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
            />
          </label>
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 flex flex-col justify-center">
            <span className="text-[10px] font-mono text-zinc-400 uppercase">Expected in Drawer</span>
            <span className="font-mono font-black text-white text-sm mt-0.5">
              KES {summary.expectedDrawer.toLocaleString()}
            </span>
          </div>
          <div
            className={`border rounded-xl p-2.5 flex flex-col justify-center col-span-2 lg:col-span-1 ${
              !summary.hasCounted
                ? 'bg-zinc-900 border-zinc-800 text-zinc-400'
                : summary.variance === 0
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : summary.variance > 0
                ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            <span className="text-[10px] font-mono uppercase">Drawer Variance</span>
            <span className="font-mono font-black text-sm mt-0.5">
              {!summary.hasCounted
                ? '—'
                : summary.variance === 0
                ? 'BALANCED (0)'
                : `${summary.variance > 0 ? '+' : ''}KES ${summary.variance.toLocaleString()}`}
            </span>
          </div>
        </div>
      </div>

      {Object.keys(summary.byWaiter).length > 0 && (
        <div className="bg-zinc-950 border border-red-500/30 p-5 rounded-2xl space-y-3">
          <h5 className="text-xs font-bold text-red-400 uppercase tracking-wider">
            ⚠️ Pending Cash Handover by Waiter
          </h5>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {Object.entries(summary.byWaiter).map(([waiterName, owed]) => (
              <div
                key={waiterName}
                className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl flex justify-between items-center gap-2"
              >
                <div>
                  <span className="font-bold text-white block">{waiterName}</span>
                  <span className="font-mono font-black text-red-400">
                    KES {owed.toLocaleString()}
                  </span>
                </div>
                <button
                  onClick={() => settleAllForWaiter(waiterName)}
                  className="bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/40 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition"
                >
                  Settle All
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <h5 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
            Cash Orders Verification ({cashOrders.length})
          </h5>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <input
              type="text"
              placeholder="Search ticket, phone, waiter..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 md:w-56 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            {(['all', 'pending', 'received', 'flagged'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setFilterMode(mode)}
                className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold uppercase transition ${
                  filterMode === mode
                    ? mode === 'flagged'
                      ? 'bg-red-500 text-white'
                      : 'bg-amber-500 text-black'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {mode === 'flagged' ? `⚠ Flagged (${summary.flaggedCount})` : mode}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading orders...</p>
        ) : cashOrders.length === 0 ? (
          <p className="text-xs text-zinc-500 font-mono text-center py-6">
            No cash orders match your filter.
          </p>
        ) : (
          <div className="space-y-2">
            {cashOrders.map((order) => (
              <CashierOrderRow
                key={order.id}
                order={order}
                received={handedOverIds.includes(Number(order.id))}
                flagged={findFlaggedPhone(order.phone, blockedPhones)}
                onToggleHandover={toggleHandover}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};