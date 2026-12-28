import React, { useState, useEffect } from 'react';
import { emitStaffNotification } from '../notifications/notificationCatalog';

interface WaiterOrderFeedProps {
  orders: any[];
  session: { username: string; badge: string; sessionToken: string };
  onRefresh: () => void;
  onAuthExpired: () => void;
}

type PaymentKind = 'cash' | 'card' | 'mpesa';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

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

const isDeliveredStatus = (status: string = '') => {
  const up = status.toUpperCase();
  return up.includes('DELIVERED') || up.includes('COMPLETED');
};

const isNoShowOrder = (status: string = '') => status.toUpperCase().includes('NO-SHOW');

const NO_SHOW_REASONS = [
  'Guest left table before delivery',
  'Wrong table / could not locate guest',
  'Guest phone unreachable',
  'Guest cancelled verbally',
];

const parseUnitBooked = (unitBooked: string = '') => {
  const cashChangeMatch = unitBooked.match(/\[CASH:[^\]]+\]/i);
  const cashChangeNote = cashChangeMatch ? cashChangeMatch[0].replace(/^\[|\]$/g, '').trim() : '';
  const cleaned = unitBooked.replace(/\s*\[CASH:[^\]]+\]/gi, '').trim();

  const match = cleaned.match(/^(.*?)\s*\[(.*)\]$/);
  if (match) {
    return { table: match[1].trim(), items: match[2].trim(), cashChangeNote };
  }
  return { table: cleaned || 'Counter / Walk-in', items: '', cashChangeNote };
};

export const WaiterOrderFeed: React.FC<WaiterOrderFeedProps> = ({
  orders,
  session,
  onRefresh,
  onAuthExpired,
}) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [viewMode, setViewMode] = useState<'all' | 'mine' | 'shift'>('all');
  const [actionError, setActionError] = useState('');
  const [noShowTargetId, setNoShowTargetId] = useState<number | null>(null);
  const [noShowReason, setNoShowReason] = useState(NO_SHOW_REASONS[0]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const patchOrder = async (orderId: number, updates: Record<string, unknown>) => {
    setActionError('');
    try {
      const res = await fetch(`${API_BASE_URL}/api/staff/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.sessionToken}`,
        },
        body: JSON.stringify(updates),
      });
      if (res.status === 401) {
        onAuthExpired();
        return false;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data?.error || 'Could not update order.');
        return false;
      }
      return true;
    } catch {
      setActionError('Network error reaching server. Try again.');
      return false;
    }
  };

  const handleClaimOrder = async (order: any) => {
    if (order.claimed_by && order.claimed_by !== session.username) {
      alert(`Order already assigned to ${order.claimed_by}`);
      return;
    }

    if (!isOnline) {
      alert('You are currently offline. Reconnect to claim orders.');
      return;
    }

    const payment = getPaymentKind(order);
    const amount = Number(order.total_amount || 0).toLocaleString();
    const newStatus =
      payment === 'cash'
        ? `CASH - Collect KES ${amount} (Claimed)`
        : payment === 'card'
        ? 'CARD (PDQ) - Claimed by Waiter'
        : 'PAID (M-Pesa) - Claimed by Waiter';

    const ok = await patchOrder(order.id, { claimed_by: session.username, status: newStatus });
    if (ok) onRefresh();
  };

  const handleDeliverOrder = async (order: any) => {
    if (!isOnline) {
      alert('Offline mode: Reconnect to mark delivery complete.');
      return;
    }

    const payment = getPaymentKind(order);
    const finalStatus =
      payment === 'cash'
        ? 'CASH - Delivered & Completed'
        : payment === 'card'
        ? 'CARD (PDQ) - Delivered & Completed'
        : 'PAID (M-Pesa) - Delivered & Completed';

    const ok = await patchOrder(order.id, {
      status: finalStatus,
      is_redeemed: true,
      delivered_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    if (ok) onRefresh();
  };

  const handleConfirmNoShow = async (order: any) => {
    if (!isOnline) {
      alert('Offline mode: Reconnect to mark a no-show.');
      return;
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nextStatus = `NO-SHOW [PENDING CHECK] - ${noShowReason} (${timeStr})`;
    const ok = await patchOrder(order.id, {
      status: nextStatus,
      is_redeemed: false,
    });
    if (ok) {
      emitStaffNotification(
        'admin',
        'admin_no_show_flagged',
        `${session.username} flagged ${order.ticket_code} (KES ${Number(order.total_amount || 0).toLocaleString()}) as No-Show: ${noShowReason}`
      );
      setNoShowTargetId(null);
      setNoShowReason(NO_SHOW_REASONS[0]);
      onRefresh();
    }
  };

  const myActiveOrders = orders.filter(
    (o) =>
      o.claimed_by === session.username &&
      !isDeliveredStatus(String(o.status || '')) &&
      !isNoShowOrder(String(o.status || ''))
  );
  const myCompletedOrders = orders.filter(
    (o) => o.claimed_by === session.username && isDeliveredStatus(String(o.status || ''))
  );
  const myCashCollected = myCompletedOrders
    .filter((o) => getPaymentKind(o) === 'cash')
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const myMpesaDelivered = myCompletedOrders.filter((o) => getPaymentKind(o) === 'mpesa').length;

  const visibleOrders =
    viewMode === 'mine'
      ? myActiveOrders
      : viewMode === 'shift'
      ? myCompletedOrders
      : orders;

  return (
    <div className="space-y-4">
      {!isOnline && (
        <div className="p-2.5 rounded-xl text-xs font-bold flex justify-between items-center bg-red-500/10 text-red-400 border border-red-500/30 animate-pulse">
          <span>Offline Mode - reconnect to claim or complete orders</span>
        </div>
      )}

      {actionError && (
        <div className="p-2.5 rounded-xl text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/30">
          {actionError}
        </div>
      )}

      {/* Personal Shift Summary (Waiter-only) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 text-center">
          <p className="text-[10px] font-mono uppercase text-zinc-400">My Delivered</p>
          <p className="text-lg font-black text-white font-mono">{myCompletedOrders.length}</p>
        </div>
        <div className="bg-zinc-900 border border-amber-500/30 rounded-2xl p-3 text-center">
          <p className="text-[10px] font-mono uppercase text-amber-400">Cash to Hand Over</p>
          <p className="text-lg font-black text-amber-400 font-mono">
            KES {myCashCollected.toLocaleString()}
          </p>
        </div>
        <div className="bg-zinc-900 border border-emerald-500/30 rounded-2xl p-3 text-center">
          <p className="text-[10px] font-mono uppercase text-emerald-400">M-Pesa Served</p>
          <p className="text-lg font-black text-emerald-400 font-mono">{myMpesaDelivered}</p>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            {viewMode === 'shift' ? 'MY SHIFT HISTORY' : 'LIVE FLOOR DISPATCH QUEUE'} ({visibleOrders.length})
          </h4>

          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setViewMode('all')}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold transition ${
                viewMode === 'all'
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              All ({orders.length})
            </button>
            <button
              onClick={() => setViewMode('mine')}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold transition ${
                viewMode === 'mine'
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              Active Mine ({myActiveOrders.length})
            </button>
            <button
              onClick={() => setViewMode('shift')}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold transition ${
                viewMode === 'shift'
                  ? 'bg-emerald-500 text-black'
                  : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              My Shift ({myCompletedOrders.length})
            </button>
          </div>
        </div>

        {visibleOrders.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-8 font-mono">
            {viewMode === 'mine'
              ? 'No active orders assigned to you yet.'
              : viewMode === 'shift'
              ? 'No completed deliveries in your shift yet.'
              : 'No active customer orders on the floor.'}
          </p>
        ) : (
          <div className="space-y-3">
            {visibleOrders.map((order) => {
              const isClaimedByMe = order.claimed_by === session.username;
              const isDelivered = isDeliveredStatus(String(order.status || ''));
              const isNoShow = isNoShowOrder(String(order.status || ''));
              const payment = getPaymentKind(order);
              const { table, items, cashChangeNote } = parseUnitBooked(order.unit_booked);
              const amount = Number(order.total_amount || 0).toLocaleString();

              return (
                <div
                  key={order.id}
                  className={`bg-zinc-950 border p-4 rounded-xl space-y-3 text-xs ${
                    isNoShow
                      ? 'border-red-500/30 opacity-75'
                      : isDelivered
                      ? 'border-zinc-800 opacity-75'
                      : isClaimedByMe
                      ? 'border-amber-500/60 ring-1 ring-amber-500/20'
                      : 'border-zinc-800'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
                          {order.ticket_code}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold border ${
                            payment === 'cash'
                              ? 'bg-red-500/15 text-red-400 border-red-500/40'
                              : payment === 'card'
                              ? 'bg-sky-500/15 text-sky-400 border-sky-500/40'
                              : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                          }`}
                        >
                          {payment === 'cash' ? 'CASH' : payment === 'card' ? 'CARD' : 'M-PESA'}
                        </span>
                        {isClaimedByMe && !isDelivered && !isNoShow && (
                          <span className="text-[10px] bg-blue-500/20 text-blue-400 border border-blue-500/40 px-2 py-0.5 rounded font-mono font-bold">
                            ASSIGNED TO YOU
                          </span>
                        )}
                        {isNoShow && (
                          <span className="text-[10px] bg-red-500/15 text-red-400 border border-red-500/40 px-2 py-0.5 rounded font-mono font-bold">
                            NO-SHOW (LOGGED)
                          </span>
                        )}
                        {isDelivered && order.delivered_at && (
                          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-mono font-bold">
                            Delivered {order.delivered_at}
                          </span>
                        )}
                      </div>
                      <h5 className="font-black text-white text-sm">{table}</h5>
                      <p className="text-[11px] text-zinc-400">
                        {order.customer_name} ({order.phone})
                      </p>
                      {items && <p className="text-[11px] text-zinc-200 font-semibold">{items}</p>}
                    </div>

                    <span className="font-black text-amber-400 font-mono text-sm whitespace-nowrap">
                      KES {amount}
                    </span>
                  </div>

                  {!isDelivered && !isNoShow && cashChangeNote && (
                    <div className="p-2.5 rounded-lg text-[11px] font-black font-mono bg-amber-500/15 text-amber-300 border border-amber-500/50">
                      {cashChangeNote}
                    </div>
                  )}

                  {!isDelivered && !isNoShow && (
                    <div
                      className={`p-2.5 rounded-lg text-[11px] font-bold border ${
                        payment === 'cash'
                          ? 'bg-red-500/15 text-red-300 border-red-500/40'
                          : payment === 'card'
                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      }`}
                    >
                      {payment === 'cash'
                        ? `COLLECT CASH (KES ${amount}): Confirm the guest is seated before pouring expensive drinks.`
                        : payment === 'card'
                        ? `CARD (PDQ) ORDER (KES ${amount}): Confirm PDQ receipt slip before completing delivery.`
                        : 'ALREADY PAID (M-Pesa): Deliver order only - do NOT collect payment.'}
                    </div>
                  )}

                  {noShowTargetId === order.id && !isDelivered && !isNoShow && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/40 space-y-2">
                      <p className="text-[10px] font-mono font-bold text-red-300 uppercase">
                        Select Reason (Sent to Manager &amp; Customer Tracker)
                      </p>
                      <select
                        value={noShowReason}
                        onChange={(e) => setNoShowReason(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-[11px] text-white font-bold"
                      >
                        {NO_SHOW_REASONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setNoShowTargetId(null)}
                          className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 font-bold text-[10px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmNoShow(order)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-[10px]"
                        >
                          Confirm No-Show
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-zinc-900">
                    <span className="text-zinc-500 font-mono">
                      {order.claimed_by ? (
                        <>
                          Waiter: <strong className="text-white">{order.claimed_by}</strong>
                        </>
                      ) : (
                        <>
                          Status:{' '}
                          <strong className="text-white">{order.status || 'Pending Dispatch'}</strong>
                        </>
                      )}
                    </span>

                    <div className="flex flex-wrap gap-2">
                      {!order.claimed_by && !isDelivered && !isNoShow && (
                        <button
                          onClick={() => handleClaimOrder(order)}
                          className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-3 py-1.5 rounded-lg text-[11px] transition"
                        >
                          Claim Order
                        </button>
                      )}

                      {isClaimedByMe && !isDelivered && !isNoShow && (
                        <>
                          <button
                            onClick={() => setNoShowTargetId(order.id)}
                            className="bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/40 font-bold px-3 py-1.5 rounded-lg text-[11px] transition"
                          >
                            Mark No-Show
                          </button>
                          <button
                            onClick={() => handleDeliverOrder(order)}
                            className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold px-3 py-1.5 rounded-lg text-[11px] transition"
                          >
                            {payment === 'cash' ? 'Cash Collected & Delivered' : 'Mark Delivered'}
                          </button>
                        </>
                      )}

                      {isDelivered && (
                        <span className="text-emerald-400 font-bold font-mono">✓ Completed</span>
                      )}
                      {isNoShow && (
                        <span className="text-red-400 font-bold font-mono">✕ Flagged for Check</span>
                      )}
                    </div>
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