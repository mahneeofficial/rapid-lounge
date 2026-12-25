import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../../supabaseClient';
import { WaiterLogin } from './WaiterLogin';
import { WaiterHeader } from './WaiterHeader';
import { PassVerifier } from './PassVerifier';
import { WaiterOrderFeed } from './WaiterOrderFeed';
import { KitchenBarDisplayTab } from '../admin/KitchenBarDisplayTab';
import { KitchenInventoryTab } from '../admin/KitchenInventoryTab';
import { CashierCounterTab } from '../admin/CashierCounterTab';
import { RoomInspectionsSection } from '../admin/backoffice/RoomInspectionsSection';
import { ErrorPage } from '../ui/ErrorPage';
import {
  getSavedSoundEnabled,
  getSavedSoundPreset,
  playNotificationSound,
  saveSoundEnabled,
  saveSoundPreset,
  type SoundPresetId,
} from '../../utils/notificationSounds';

type StaffRole = 'waiter' | 'bartender' | 'chef' | 'cashier' | 'housekeeping';

interface WaiterSession {
  username: string;
  badge: string;
  role: StaffRole;
}

const VALID_ROLES: StaffRole[] = ['waiter', 'bartender', 'chef', 'cashier', 'housekeeping'];

const ROLE_META: Record<StaffRole, { icon: string; title: string; subtitle: string }> = {
  waiter: { icon: '🛵', title: 'WAITER FLOOR DISPATCH', subtitle: 'Table Delivery & Pass Scan' },
  bartender: { icon: '🍹', title: 'BARTENDER KDS SCREEN', subtitle: 'Live Drink Queue & Dispatch' },
  chef: { icon: '📋', title: 'KITCHEN MANAGER CONSOLE', subtitle: 'Daily Stock, Waste & Prep QC' },
  cashier: { icon: '💵', title: 'CASHIER / COUNTER DESK', subtitle: 'Cash Handover & M-Pesa Totals' },
  housekeeping: { icon: '🛏️', title: 'ROOM CHECKER PORTAL', subtitle: 'Check-Out Inspections & Linen QC' },
};

const normalizeRole = (role?: string, badge: string = ''): StaffRole => {
  const r = String(role || '').toLowerCase() as StaffRole;
  if (VALID_ROLES.includes(r)) return r;
  const b = badge.toLowerCase();
  if (b.includes('bar')) return 'bartender';
  if (b.includes('chef') || b.includes('kitchen') || b.includes('cook')) return 'chef';
  if (b.includes('cashier') || b.includes('counter')) return 'cashier';
  if (b.includes('house') || b.includes('room') || b.includes('clean')) return 'housekeeping';
  return 'waiter';
};

const shouldAlertRole = (role: StaffRole | undefined, orderStatus: string): boolean => {
  if (!role || role === 'housekeeping') return false;
  if (role === 'cashier') return orderStatus.toLowerCase().includes('cash');
  return true;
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
        role: normalizeRole(parsed.role, parsed.badge),
      };
    } catch {
      return null;
    }
  });

  const [showLoginForm, setShowLoginForm] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [flashMsg, setFlashMsg] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getSavedSoundEnabled);
  const [soundPreset, setSoundPreset] = useState<SoundPresetId>(getSavedSoundPreset);
  const lastSeenOrderId = useRef<number | null>(null);
  const todayStr = new Date().toISOString().split('T')[0];

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () =>
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported'
  );

  useEffect(() => {
    if (!isOpen) return;
    fetchOrders();
    if (session?.role === 'housekeeping') fetchInspections();
    const interval = setInterval(fetchOrders, 3000);
    return () => clearInterval(interval);
  }, [isOpen, notifPermission, soundEnabled, soundPreset, session?.role]);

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
      const { data } = await supabase.from('orders').select('*').order('id', { ascending: false });
      if (data && data.length > 0) {
        const newest = data[0];
        if (
          lastSeenOrderId.current !== null &&
          newest.id > lastSeenOrderId.current &&
          shouldAlertRole(session?.role, String(newest.status || ''))
        ) {
          if (soundEnabled) playNotificationSound(soundPreset);
          if (notifPermission === 'granted' && typeof Notification !== 'undefined') {
            new Notification(`New Order: ${newest.ticket_code}`, {
              body: `${newest.customer_name} • ${newest.unit_booked} — KES ${Number(newest.total_amount || 0).toLocaleString()}`,
              icon: '/logo.png',
            });
          }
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

  const fetchInspections = async () => {
    const { data } = await supabase
      .from('room_inspections')
      .select('*')
      .order('id', { ascending: false })
      .limit(30);
    if (data) setInspections(data);
  };

  const handleFlash = (msg: string) => {
    setFlashMsg(msg);
    setTimeout(() => setFlashMsg(null), 2500);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    saveSoundEnabled(next);
    if (next) playNotificationSound(soundPreset);
  };

  const handleChangeSoundPreset = (preset: SoundPresetId) => {
    setSoundPreset(preset);
    saveSoundPreset(preset);
    playNotificationSound(preset);
  };

  const handleEnableAlerts = async () => {
    playNotificationSound(soundPreset);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return;
    }
    const result = await Notification.requestPermission();
    setNotifPermission(result);
  };

  const handleLoginSuccess = (username: string, badge: string, role?: string) => {
    const sessionData: WaiterSession = { username, badge, role: normalizeRole(role, badge) };
    localStorage.setItem('rl_active_waiter_session', JSON.stringify(sessionData));
    setSession(sessionData);
    setShowLoginForm(false);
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
    setShowLoginForm(false);
    onClose();
  };

  if (!isOpen) return null;

  const currentMeta = session ? ROLE_META[session.role] : ROLE_META.waiter;

  return (
    <div className="fixed inset-0 bg-zinc-950/98 backdrop-blur-md z-50 flex flex-col p-4 sm:p-6 overflow-y-auto">
      <WaiterHeader
        icon={currentMeta.icon}
        title={currentMeta.title}
        subtitle={currentMeta.subtitle}
        username={session?.username}
        badge={session?.badge}
        soundEnabled={soundEnabled}
        soundPreset={soundPreset}
        notifPermission={notifPermission}
        onToggleSound={handleToggleSound}
        onChangeSoundPreset={handleChangeSoundPreset}
        onEnableAlerts={handleEnableAlerts}
        onLogout={handleLogout}
        onClose={onClose}
      />

      {flashMsg && (
        <div className="max-w-5xl mx-auto w-full mt-3 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-bold">
          {flashMsg}
        </div>
      )}

      {!session ? (
        showLoginForm ? (
          <WaiterLogin onLoginSuccess={handleLoginSuccess} />
        ) : (
          <ErrorPage
            code="401"
            onPrimary={() => setShowLoginForm(true)}
            onSecondary={onClose}
          />
        )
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
          {session.role === 'housekeeping' && (
            <RoomInspectionsSection
              todayStr={todayStr}
              inspections={inspections}
              onRefresh={fetchInspections}
              onFlash={handleFlash}
            />
          )}
        </div>
      )}
    </div>
  );
};