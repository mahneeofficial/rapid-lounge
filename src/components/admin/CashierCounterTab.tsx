import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';

const isCashOrder = (status: string = '') => status.toUpperCase().includes('CASH');

const normalizePhoneTail = (raw: string = '') => {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
};

interface BlockedPhone {
  id: number;
  phone: string;
  reason: string;
}

export const CashierCounterTab: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [handedOverIds, setHandedOverIds] = useState<number[]>([]);
  const [blockedPhones, setBlockedPhones] = useState<BlockedPhone[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'received' | 'flagged'>('all');

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 4000);
    return () => clearInterval(interval);
  }, []);

  const fetchAll = async () => {
    const [
      { data: orderData },
      { data: handoverData },
      { data: blockedData },
    ] = await Promise.all([
      supabase.from('orders').select('*').order('id', { ascending: false }),
      supabase.from('cash_handovers').select('order_id'),
      supabase.from('blocked_phones').select('id, phone, reason'),
    ]);

    if (orderData) setOrders(orderData);
    if (handoverData) {
      setHandedOverIds(handoverData.map((row: any) => Number(row.order_id)));
    }
    if (blockedData) {
      setBlockedPhones(blockedData as BlockedPhone[]);
    }
    setLoading(false);
  };

  const getFlaggedMatch = (phone: string = ''): BlockedPhone | undefined => {
    const tail = normalizePhoneTail(phone);
    if (!tail) return undefined;
    return blockedPhones.find((b) => normalizePhoneTail(b.phone) === tail);
  };

  const toggleHandover = async (orderId: number) => {
    setErrorMsg('');
    const alreadyReceived = handedOverIds.includes(orderId);

    if (alreadyReceived) {
      const { error } = await supabase.from('cash_handovers').delete().eq('order_id', orderId);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setHandedOverIds((prev) => prev.filter((id) => id !== orderId));
    } else {
      const { error } = await supabase
        .from('cash_handovers')
        .insert([{ order_id: orderId, received_at: new Date().toISOString() }]);
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setHandedOverIds((prev) => [...prev, orderId]);
    }
  };

  const settleAllForWaiter = async (waiterName: string) => {
    setErrorMsg('');
    const pendingForWaiter = orders.filter(
      (o) =>
        isCashOrder(o.status) &&
        (o.claimed_by || 'Unassigned') === waiterName &&
        !handedOverIds.includes(Number(o.id))
    );

    if (pendingForWaiter.length === 0) return;

    const payload = pendingForWaiter.map((o) => ({
      order_id: Number(o.id),
      received_at: new Date().toISOString(),
    }));

    const { error } = await supabase.from('cash_handovers').insert(payload);
    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setHandedOverIds((prev) => [
      ...new Set([...prev, ...pendingForWaiter.map((o) => Number(o.id))]),
    ]);
  };

  const handleExportCSV = () => {
    const cashOrdersList = orders.filter((o) => isCashOrder(o.status));
    if (cashOrdersList.length === 0) return;

    const headers = ['Ticket Code', 'Customer', 'Phone', 'Waiter', 'Items/Table', 'Amount (KES)', 'Cash Handed Over', 'Flagged'];
    const rows = cashOrdersList.map((o) => {
      const received = handedOverIds.includes(Number(o.id)) ? 'Yes' : 'No';
      const flagged = getFlaggedMatch(o.phone) ? 'YES' : 'No';
      return [
        o.ticket_code,
        `"${String(o.customer_name || '').replace(/"/g, '""')}"`,
        o.phone || '',
        `"${o.claimed_by || 'Unassigned'}"`,
        `"${String(o.unit_booked || '').replace(/"/g, '""')}"`,
        o.total_amount || 0,
        received,
        flagged,
      ];
    });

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
        if (getFlaggedMatch(o.phone)) flaggedCount++;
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
        const flagged = Boolean(getFlaggedMatch(o.phone));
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
            Supabase error: {errorMsg}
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
            {cashOrders.map((order) => {
              const received = handedOverIds.includes(Number(order.id));
              const flagged = getFlaggedMatch(order.phone);

              return (
                <div
                  key={order.id}
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs ${
                    flagged
                      ? 'bg-red-500/10 border-red-500/60'
                      : received
                      ? 'bg-emerald-500/5 border-emerald-500/30'
                      : 'bg-zinc-900 border-zinc-800'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-amber-400">
                        {order.ticket_code}
                      </span>
                      <span className="text-zinc-400 font-mono text-[10px]">
                        Waiter:{' '}
                        <strong className="text-white">{order.claimed_by || 'Unassigned'}</strong>
                      </span>
                      {flagged && (
                        <span
                          title={flagged.reason}
                          className="text-[10px] font-mono font-black bg-red-500 text-white px-2 py-0.5 rounded-md animate-pulse"
                        >
                          ⚠ FLAGGED NUMBER
                        </span>
                      )}
                    </div>
                    <p className="text-white font-bold">
                      {order.customer_name}{' '}
                      <span className="text-zinc-400 font-mono font-normal text-[11px]">
                        ({order.phone || 'No phone'})
                      </span>
                    </p>
                    <p className="text-[11px] text-zinc-400">{order.unit_booked}</p>
                    {flagged && (
                      <p className="text-[11px] font-bold text-red-400">
                        Flag reason: {flagged.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-black text-amber-400 text-sm">
                      KES {Number(order.total_amount || 0).toLocaleString()}
                    </span>
                    <button
                      onClick={() => toggleHandover(Number(order.id))}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                        received
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : 'bg-amber-500 hover:bg-amber-600 text-black'
                      }`}
                    >
                      {received ? '✓ Received at Till' : 'Mark Cash Received'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};