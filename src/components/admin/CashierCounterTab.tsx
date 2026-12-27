import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import { adminInsert, adminDelete } from '../../utils/adminApi';
import { isCashOrder, findFlaggedPhone, type BlockedPhone } from './cashier/cashierUtils';
import { CashierOrderRow } from './cashier/CashierOrderRow';

export const CashierCounterTab: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [handoverMap, setHandoverMap] = useState<Record<number, number>>({});
  const [blockedPhones, setBlockedPhones] = useState<BlockedPhone[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'received' | 'flagged'>('all');

  const handedOverIds = useMemo(() => Object.keys(handoverMap).map(Number), [handoverMap]);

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
        isCashOrder(o.status) &&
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

  const handleExportCSV = () => {
    const cashOrdersList = orders.filter((o) => isCashOrder(o.status));
    if (cashOrdersList.length === 0) return;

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

    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `Rapid_Lounge_Cashier_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const summary = useMemo(() => {
    let mpesaTotal = 0;
    let cashTotal = 0;
    let cashCollectedAtTill = 0;
    let cashOutstanding = 0;
    let flaggedCount = 0;
    const byWaiter: Record<string, number> = {};

    orders.forEach((o) => {
      const amt = Number(o.total_amount || 0);
      if (isCashOrder(o.status)) {
        cashTotal += amt;
        if (findFlaggedPhone(o.phone, blockedPhones)) flaggedCount++;
        if (handedOverIds.includes(Number(o.id))) {
          cashCollectedAtTill += amt;
        } else {
          cashOutstanding += amt;
          const waiter = o.claimed_by || 'Unassigned';
          byWaiter[waiter] = (byWaiter[waiter] || 0) + amt;
        }
      } else {
        mpesaTotal += amt;
      }
    });

    return {
      mpesaTotal,
      cashTotal,
      cashCollectedAtTill,
      cashOutstanding,
      flaggedCount,
      grandTotal: mpesaTotal + cashTotal,
      byWaiter,
    };
  }, [orders, handedOverIds, blockedPhones]);

  const cashOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders
      .filter((o) => isCashOrder(o.status))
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
              Track M-Pesa Till 1815773 totals vs. Cash collected by waiters, with automatic flagged-phone fraud alerts.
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-emerald-400 font-mono uppercase">M-Pesa Sales</p>
            <p className="text-base font-black text-emerald-300 font-mono mt-0.5">
              KES {summary.mpesaTotal.toLocaleString()}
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
          <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl">
            <p className="text-[10px] text-zinc-400 font-mono uppercase">Total Shift Revenue</p>
            <p className="text-base font-black text-white font-mono mt-0.5">
              KES {summary.grandTotal.toLocaleString()}
            </p>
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