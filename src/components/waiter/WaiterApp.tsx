import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../../supabaseClient';
import { WaiterLogin } from './WaiterLogin';
import { PassVerifier } from './PassVerifier';
import { WaiterOrderFeed } from './WaiterOrderFeed';
import { KitchenBarDisplayTab } from '../admin/KitchenBarDisplayTab';
import { KitchenInventoryTab } from '../admin/KitchenInventoryTab';
import { CashierCounterTab } from '../admin/CashierCounterTab';

type StaffRole = 'waiter' | 'bartender' | 'chef' | 'cashier';

interface WaiterSession {
  username: string;
  badge: string;
  role: StaffRole;
}

const detectRoleFromBadge = (badge: string = ''): StaffRole => {
  const b = badge.toLowerCase();
  if (b.includes('bar')) return 'bartender';
  if (b.includes('chef') || b.includes('kitchen') || b.includes('cook')) return 'chef';
  if (b.includes('cashier') || b.includes('counter')) return 'cashier';
  return 'waiter';
};

export const WaiterApp: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const [session, setSession] = useState<WaiterSession | null>(() => {
    try {
      const saved = localStorage.getItem('rl_active_waiter_session');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      return {
        username: parsed.username,
        badge: parsed.badge,
        role: parsed.role || detectRoleFromBadge(parsed.badge),
      };
    } catch {
      return null;
    }
  });

  const [orders, setOrders] = useState<any[]>([]);
  const lastSeenOrderId = useRef<number | null>(null);

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported')
  );

  // Poll orders + trigger real OS notification on new arrivals
  useEffect(() => {
    if (!isOpen) return;

    fetchOrders();
    const interval = setInterval(fetchOrders, 3000);
    return () => clearInterval(interval);
  }, [isOpen, notifPermission]);

  // Live online heartbeat for Admin's "Last Seen" indicator
  useEffect(() => {
    if (!isOpen || !session?.username) return;

    const sendHeartbeat = async () => {
      try {
        await supabase
          .from('waiters')
          .update({ is_online: true, last_seen: new Date().toISOString() })
          .eq('name', session.username);
      } catch {
        // Ignore offline errors
      }
    };

    sendHeartbeat();
    const hb = setInterval(sendHeartbeat, 20000);

    return () => {
      clearInterval(hb);
      supabase
        .from('waiters')
        .update({ is_online: false, last_seen: new Date().toISOString() })
        .eq('name', session.username);
    };
  }, [isOpen, session?.username]);

  const fetchOrders = async () => {
    try {
      const { data } = await supabase
        .from('orders')
        .select('*')
        .order('id', { ascending: false });

      if (data && data.length > 0) {
        const newest = data[0];
        if (
          lastSeenOrderId.current !== null &&
          newest.id > lastSeenOrderId.current &&
          notifPermission === 'granted' &&
          typeof Notification !== 'undefined'
        ) {
          new Notification(`New Order: ${newest.ticket_code}`, {
            body: `${newest.customer_name} • ${newest.unit_booked} — KES ${Number(newest.total_amount || 0).toLocaleString()}`,
            icon: '/src/assets/logo.png',
          });
        }
        lastSeenOrderId.current = newest.id;
        setOrders(data);
      } else if (data) {
        setOrders([]);
      }
    } catch {
      // Offline fallback
    }
  };

  const handleEnableAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return;
    }
    const result = await Notification.requestPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      new Notification('Rapid Lounge Order Alerts Enabled', {
        body: 'You will be notified immediately when a new order arrives.',
        icon: '/src/assets/logo.png',
      });
    }
  };

  const handleLoginSuccess = (username: string, badge: string) => {
    const role = detectRoleFromBadge(badge);
    const sessionData: WaiterSession = { username, badge, role };
    localStorage.setItem('rl_active_waiter_session', JSON.stringify(sessionData));
    setSession(sessionData);
  };

  const handleLogout = async () => {
    if (session?.username) {
      await supabase
        .from('waiters')
        .update({ is_online: false, last_seen: new Date().toISOString() })
        .eq('name', session.username);
    }
    localStorage.removeItem('rl_active_waiter_session');
    setSession(null);
    onClose();
  };

  if (!isOpen) return null;

  const roleMeta: Record<StaffRole, { icon: string; title: string; subtitle: string }> = {
    waiter: { icon: '🛵', title: 'WAITER FLOOR DISPATCH', subtitle: 'Table Delivery & Pass Scan' },
    bartender: { icon: '🍹', title: 'BARTENDER KDS SCREEN', subtitle: 'Live Drink Queue & Dispatch' },
    chef: { icon: '🍳', title: 'KITCHEN & PREP CONSOLE', subtitle: 'Daily Stock, Waste & QC' },
    cashier: { icon: '💵', title: 'CASHIER / COUNTER DESK', subtitle: 'Cash Handover & M-Pesa Totals' },
  };

  const currentMeta = session ? roleMeta[session.role] : roleMeta.waiter;

  return (
    <div className="fixed inset-0 bg-zinc-950/98 backdrop-blur-md z-50 flex flex-col p-4 sm:p-6 overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 max-w-5xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-500 text-black font-black rounded-xl flex items-center justify-center text-lg shrink-0">
            {currentMeta.icon}
          </div>
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              {currentMeta.title}
            </h3>
            <p className="text-[10px] text-zinc-400">
              {currentMeta.subtitle} • Isolated Staff Terminal
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {session && notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
            <button
              onClick={handleEnableAlerts}
              className="text-[11px] bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/40 px-3 py-1.5 rounded-xl font-bold transition"
            >
              🔔 Enable Order Alerts
            </button>
          )}
          {session && notifPermission === 'granted' && (
            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-full font-mono font-bold">
              🔔 Alerts ON
            </span>
          )}

          {session ? (
            <>
              <span className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1 rounded-full font-bold">
                {session.username} ({session.badge})
              </span>
              <button
                onClick={handleLogout}
                className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1.5 rounded-xl font-bold"
              >
                Logout
              </button>
            </>
          ) : (
            <button
              onClick={onClose}
              className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1.5 rounded-xl"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {!session ? (
        <WaiterLogin onLoginSuccess={handleLoginSuccess} />
      ) : (
        <div className="max-w-5xl mx-auto w-full my-5 space-y-6 flex-1">
          {session.role === 'waiter' && (
            <>
              <PassVerifier />
              <WaiterOrderFeed orders={orders} session={session} onRefresh={fetchOrders} />
            </>
          )}

          {session.role === 'bartender' && <KitchenBarDisplayTab />}
          {session.role === 'chef' && <KitchenInventoryTab />}
          {session.role === 'cashier' && <CashierCounterTab />}
        </div>
      )}
    </div>
  );
};