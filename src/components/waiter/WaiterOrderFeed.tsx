import React, { useState, useEffect } from 'react';
import { emitStaffNotification } from '../notifications/notificationCatalog';
import {
  NO_SHOW_REASONS,
  getPaymentKind,
  isDeliveredStatus,
  isNoShowOrder,
} from './orderFeed/orderFeedUtils';
import { WaiterOrderCard } from './orderFeed/WaiterOrderCard';

interface WaiterOrderFeedProps {
  orders: any[];
  session: { username: string; badge: string; sessionToken: string };
  onRefresh: () => void;
  onAuthExpired: () => void;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const OVERDUE_MINUTES = 10;
const MAX_ACTIVE_CLAIMS = 1;

const isOverdueActiveOrder = (order: any): boolean => {
  const status = String(order?.status || '');
  if (isDeliveredStatus(status) || isNoShowOrder(status)) return false;
  if (!order?.created_at) return false;
  const ageMin = (Date.now() - new Date(order.created_at).getTime()) / 60000;
  return Number.isFinite(ageMin) && ageMin >= OVERDUE_MINUTES;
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

  const myActiveOrders = orders.filter(
    (o) =>
      o.claimed_by === session.username &&
      !isDeliveredStatus(String(o.status || '')) &&
      !isNoShowOrder(String(o.status || ''))
  );
  const myCompletedOrders = orders.filter(
    (o) => o.claimed_by === session.username && isDeliveredStatus(String(o.status || ''))
  );
  const overdueOrders = orders.filter(isOverdueActiveOrder);

  const handleClaimOrder = async (order: any) => {
    if (order.claimed_by && order.claimed_by !== session.username) {
      alert(`Order already assigned to ${order.claimed_by}`);
      return;
    }
    if (!isOnline) {
      alert('You are currently offline. Reconnect to claim orders.');
      return;
    }
    if (!order.claimed_by && myActiveOrders.length >= MAX_ACTIVE_CLAIMS) {
      const currentCode = myActiveOrders[0]?.ticket_code || 'your current order';
      setActionError(
        `Finish delivering ${currentCode} first before claiming another order (max ${MAX_ACTIVE_CLAIMS} active at a time).`
      );
      setViewMode('mine');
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

    if (await patchOrder(order.id, { claimed_by: session.username, status: newStatus })) {
      onRefresh();
    }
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
    if (await patchOrder(order.id, { status: nextStatus, is_redeemed: false })) {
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

  const myCashCollected = myCompletedOrders
    .filter((o) => getPaymentKind(o) === 'cash')
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const myMpesaDelivered = myCompletedOrders.filter((o) => getPaymentKind(o) === 'mpesa').length;

  const visibleOrders =
    viewMode === 'mine' ? myActiveOrders : viewMode === 'shift' ? myCompletedOrders : orders;

  return (
    <div className="space-y-4">
      {!isOnline && (
        <div className="p-2.5 rounded-xl text-xs font-bold flex justify-between items-center bg-red-500/10 text-red-400 border border-red-500/30 animate-pulse">
          <span>Offline Mode - reconnect to claim or complete orders</span>
        </div>
      )}

      {overdueOrders.length > 0 && (
        <div className="p-3 rounded-xl text-xs font-bold bg-red-500/10 text-red-300 border border-red-500/40 flex items-center justify-between gap-2">
          <span>
            ⏰ {overdueOrders.length} active order{overdueOrders.length === 1 ? '' : 's'} waiting over {OVERDUE_MINUTES} mins — please check or assist!
          </span>
          <span className="font-mono text-[10px] text-red-400 shrink-0">
            {overdueOrders.map((o) => o.ticket_code).slice(0, 3).join(', ')}
          </span>
        </div>
      )}

      {actionError && (
        <div className="p-2.5 rounded-xl text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/30">
          {actionError}
        </div>
      )}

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
            {[
              { key: 'all', label: `All (${orders.length})`, active: 'bg-amber-500 text-black' },
              { key: 'mine', label: `Active Mine (${myActiveOrders.length})`, active: 'bg-amber-500 text-black' },
              { key: 'shift', label: `My Shift (${myCompletedOrders.length})`, active: 'bg-emerald-500 text-black' },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setViewMode(tab.key as 'all' | 'mine' | 'shift')}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold transition ${
                  viewMode === tab.key
                    ? tab.active
                    : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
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
            {visibleOrders.map((order) => (
              <WaiterOrderCard
                key={order.id}
                order={order}
                username={session.username}
                isNoShowOpen={noShowTargetId === order.id}
                noShowReason={noShowReason}
                onChangeNoShowReason={setNoShowReason}
                onOpenNoShow={setNoShowTargetId}
                onCancelNoShow={() => setNoShowTargetId(null)}
                onConfirmNoShow={handleConfirmNoShow}
                onClaim={handleClaimOrder}
                onDeliver={handleDeliverOrder}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};