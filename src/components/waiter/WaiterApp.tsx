import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../../supabaseClient';
import { WaiterLogin } from './WaiterLogin';
import { WaiterHeader } from './WaiterHeader';
import { PassVerifier } from './PassVerifier';
import { GateGuestList } from './GateGuestList';
import { WaiterOrderFeed } from './WaiterOrderFeed';
import { WaiterCallQueue } from './WaiterCallQueue';
import { OpenTabsPanel } from './OpenTabsPanel';
import { StaffFeedbackBox } from './StaffFeedbackBox';
import { KitchenBarDisplayTab } from '../admin/KitchenBarDisplayTab';
import { KitchenInventoryTab } from '../admin/KitchenInventoryTab';
import { CashierCounterTab } from '../admin/CashierCounterTab';
import { RoomInspectionsSection } from '../admin/backoffice/RoomInspectionsSection';
import { ErrorPage } from '../ui/ErrorPage';
import { emitStaffNotification } from '../notifications/notificationCatalog';
import { useWakeLock } from '../../hooks/useWakeLock';
import {
  getSavedSoundEnabled,
  getSavedSoundPreset,
  playNotificationSound,
  saveSoundEnabled,
  saveSoundPreset,
  type SoundPresetId,
} from '../../utils/notificationSounds';

type StaffRole = 'waiter' | 'bartender' | 'chef' | 'cashier' | 'housekeeping' | 'bouncer';

interface WaiterSession {
  username: string;
  badge: string;
  role: StaffRole;
  sessionToken: string;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const VALID_ROLES: StaffRole[] = ['waiter', 'bartender', 'chef', 'cashier', 'housekeeping', 'bouncer'];

const ROLE_META: Record<StaffRole, { icon: string; title: string; subtitle: string }> = {
  waiter: { icon: '🛵', title: 'WAITER FLOOR DISPATCH', subtitle: 'Table Delivery & Pass Scan' },
  bartender: { icon: '🍹', title: 'BARTENDER KDS SCREEN', subtitle: 'Live Drink Queue & Dispatch' },
  chef: { icon: '📋', title: 'KITCHEN MANAGER CONSOLE', subtitle: 'Daily Stock, Waste & Prep QC' },
  cashier: { icon: '💵', title: 'CASHIER / COUNTER DESK', subtitle: 'Cash Handover & M-Pesa Totals' },
  housekeeping: { icon: '🛏️', title: 'ROOM CHECKER PORTAL', subtitle: 'Check-Out Inspections & Linen QC' },
  bouncer: { icon: '🚪', title: 'GATE SECURITY PORTAL', subtitle: 'Pass Scan & Guest List Check-In' },
};

const normalizeRole = (role?: string, badge: string = ''): StaffRole => {
  const r = String(role || '').toLowerCase() as StaffRole;
  if (VALID_ROLES.includes(r)) return r;
  const b = badge.toLowerCase();
  if (b.includes('bounc') || b.includes('secur') || b.includes('gate') || b.includes('door')) return 'bouncer';
  if (b.includes('bar')) return 'bartender';
  if (b.includes('chef') || b.includes('kitchen') || b.includes('cook')) return 'chef';
  if (b.includes('cashier') || b.includes('counter')) return 'cashier';
  if (b.includes('house') || b.includes('room') || b.includes('clean')) return 'housekeeping';
  return 'waiter';
};

const shouldAlertRole = (role: StaffRole | undefined, orderStatus: string): boolean => {
  if (!role || role === 'housekeeping' || role === 'bouncer') return false;
  if (role === 'cashier') return orderStatus.toLowerCase().includes('cash');
  return true;
};

const readStoredToken = (username: string, fallback = ''): string => {
  if (fallback) return fallback;
  try {
    const raw = localStorage.getItem(`session_${username.toLowerCase()}`);
    if (!raw) return '';
    return String(JSON.parse(raw)?.sessionToken || '');
  } catch {
    return '';
  }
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
      const token = readStoredToken(String(parsed.username || ''), String(parsed.sessionToken || ''));
      if (!token) return null;
      return {
        username: parsed.username,
        badge: parsed.badge,
        role: normalizeRole(parsed.role, parsed.badge),
        sessionToken: token,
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

  useWakeLock(isOpen && Boolean(session));

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () =>
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported'
  );

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const clearLocalSession = useCallback(() => {
    localStorage.removeItem('rl_active_waiter_session');
    setSession(null);
    setShowLoginForm(false);
  }, []);

  const fetchOrders = useCallback(async () => {
    if (!session?.sessionToken || session.role === 'bouncer' || session.role === 'housekeeping') return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/staff/orders`, {
        headers: { Authorization: `Bearer ${session.sessionToken}` },
      });
      if (res.status === 401) {
        clearLocalSession();
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      const data = Array.isArray(json?.data) ? json.data : [];

      if (data.length > 0) {
        const newest = data[0];
        if (
          lastSeenOrderId.current !== null &&
          newest.id > lastSeenOrderId.current &&
          shouldAlertRole(session.role, String(newest.status || ''))
        ) {
          const msg = `${newest.customer_name} • ${newest.unit_booked} — KES ${Number(
            newest.total_amount || 0
          ).toLocaleString()}`;
          if (session.role === 'waiter') {
            emitStaffNotification('waiter', 'waiter_order_assigned', msg, `New Order: ${newest.ticket_code}`);
          } else if (session.role === 'bartender' || session.role === 'chef') {
            emitStaffNotification(session.role, 'station_new_ticket', msg, `New Ticket: ${newest.ticket_code}`);
          } else if (session.role === 'cashier') {
            emitStaffNotification('cashier', 'cashier_new_cash_order', msg, `Cash Order: ${newest.ticket_code}`);
          }

          if (soundEnabled) playNotificationSound(soundPreset);
          if (notifPermission === 'granted' && typeof Notification !== 'undefined') {
            new Notification(`New Order: ${newest.ticket_code}`, {
              body: msg,
              icon: '/logo.png',
            });
          }
        }
        lastSeenOrderId.current = newest.id;
      }
      setOrders(data);
    } catch {
      // Offline fallback
    }
  }, [session?.sessionToken, session?.role, soundEnabled, soundPreset, notifPermission, clearLocalSession]);

  const fetchInspections = useCallback(async () => {
    const { data } = await supabase
      .from('room_inspections')
      .select('*')
      .order('id', { ascending: false })
      .limit(30);
    if (data) setInspections(data);
  }, []);

  useEffect(() => {
    if (!isOpen || !session?.sessionToken) return;
    if (session.role === 'housekeeping') {
      fetchInspections();
      return;
    }
    if (session.role === 'bouncer') return;

    fetchOrders();
    const interval = setInterval(() => {
      if (document.hidden) return;
      fetchOrders();
    }, 3000);

    const onVisibility = () => {
      if (!document.hidden) fetchOrders();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isOpen, session?.sessionToken, session?.role, fetchOrders, fetchInspections]);

  useEffect(() => {
    if (!isOpen || !session?.sessionToken) return;
    const sendHeartbeat = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`${API_BASE_URL}/api/staff/heartbeat`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.sessionToken}` },
        });
        if (res.status === 401) clearLocalSession();
      } catch {
        // Ignore offline errors
      }
    };
    sendHeartbeat();
    const hb = setInterval(sendHeartbeat, 20000);
    const onVisibility = () => {
      if (!document.hidden) sendHeartbeat();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(hb);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isOpen, session?.sessionToken, clearLocalSession]);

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
    const token = readStoredToken(username);
    const sessionData: WaiterSession = {
      username,
      badge,
      role: normalizeRole(role, badge),
      sessionToken: token,
    };
    localStorage.setItem('rl_active_waiter_session', JSON.stringify(sessionData));
    setSession(sessionData);
    setShowLoginForm(false);
  };

  const handleLogout = async () => {
    if (session?.sessionToken) {
      await fetch(`${API_BASE_URL}/api/staff/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.sessionToken}` },
      }).catch(() => {});
    }
    clearLocalSession();
    onClose();
  };

  if (!isOpen) return null;

  const currentMeta = session ? ROLE_META[session.role] : ROLE_META.waiter;

  return (
    <div className="fixed inset-0 h-[100dvh] bg-zinc-950/98 backdrop-blur-md z-50 flex flex-col p-4 sm:p-6 pb-28 sm:pb-32 overflow-y-auto overscroll-contain">
      <WaiterHeader
        icon={currentMeta.icon}
        title={currentMeta.title}
        subtitle={currentMeta.subtitle}
        username={session?.username}
        badge={session?.badge}
        role={session?.role}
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
          {session.role !== 'housekeeping' && (
            <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl px-4 py-3 text-[11px] text-amber-200 font-medium flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono font-bold uppercase text-amber-400">
                ⚠ Security Rule:
              </span>
              <span>
                Serve <strong>ONLY</strong> orders listed in this portal — never from a guest&apos;s phone screenshot. For Manual Till <strong>1815773</strong> codes, confirm the real SMS &amp; exact amount on the lounge phone before serving. Confirm cash orders above <strong>KES 3,000</strong> at the table.
              </span>
            </div>
          )}

          {session.role === 'bouncer' && (
            <>
              <PassVerifier
                staffName={session.username}
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
              <GateGuestList
                staffName={session.username}
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
            </>
          )}
          {session.role === 'waiter' && (
            <>
              <PassVerifier
                staffName={session.username}
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
              <GateGuestList
                staffName={session.username}
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
              <WaiterCallQueue
                username={session.username}
                onSoundAlert={() => {
                  if (soundEnabled) playNotificationSound(soundPreset);
                }}
              />
              <OpenTabsPanel sessionToken={session.sessionToken} onAuthExpired={clearLocalSession} />
              <WaiterOrderFeed
                orders={orders}
                session={session}
                onRefresh={fetchOrders}
                onAuthExpired={clearLocalSession}
              />
            </>
          )}
          {session.role === 'bartender' && (
            <>
              <OpenTabsPanel sessionToken={session.sessionToken} onAuthExpired={clearLocalSession} />
              <KitchenBarDisplayTab
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
            </>
          )}
          {session.role === 'chef' && (
            <KitchenInventoryTab staffSessionToken={session.sessionToken} />
          )}
          {session.role === 'cashier' && (
            <>
              <PassVerifier
                staffName={session.username}
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
              <GateGuestList
                staffName={session.username}
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
              <OpenTabsPanel sessionToken={session.sessionToken} onAuthExpired={clearLocalSession} />
              <CashierCounterTab
                sessionToken={session.sessionToken}
                onAuthExpired={clearLocalSession}
              />
            </>
          )}
          {session.role === 'housekeeping' && (
            <RoomInspectionsSection
              todayStr={todayStr}
              inspections={inspections}
              onRefresh={fetchInspections}
              onFlash={handleFlash}
            />
          )}

          <StaffFeedbackBox
            username={session.username}
            badge={session.badge}
            role={session.role}
            sessionToken={session.sessionToken}
          />
        </div>
      )}
    </div>
  );
};