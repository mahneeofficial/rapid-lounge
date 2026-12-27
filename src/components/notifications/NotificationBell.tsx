import React, { useState, useEffect, useRef } from 'react';
import {
  NOTIFICATION_DEFAULTS,
  type CustomerNotificationItem,
  type NotificationRole,
} from './notificationCatalog';
import {
  SOUND_PRESETS,
  getSavedSoundPreset,
  saveSoundPreset,
  getSavedSoundEnabled,
  saveSoundEnabled,
  playNotificationSound,
  type SoundPresetId,
} from '../../utils/notificationSounds';

type AlertMode = 'sound' | 'vibrate' | 'mute';

interface NotificationBellProps {
  role?: NotificationRole;
  title?: string;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

const urlBase64ToUint8Array = (base64String: string): Uint8Array<ArrayBuffer> => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const formatDateTime = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const datePart = d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timePart = d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} • ${timePart}`;
};

const triggerVibrate = () => {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([160, 80, 160]);
    }
  } catch {
    // Ignore unsupported vibration API
  }
};

export const NotificationBell: React.FC<NotificationBellProps> = ({
  role = 'customer',
  title = 'Notifications',
}) => {
  const storageKey =
    role === 'customer' ? 'rl_guest_notifications_v1' : `rl_${role}_notifications_v1`;
  const enabledKey =
    role === 'customer' ? 'rl_guest_notify_enabled_v1' : `rl_${role}_notify_enabled_v1`;
  const modeKey =
    role === 'customer' ? 'rl_guest_alert_mode_v1' : `rl_${role}_alert_mode_v1`;

  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<CustomerNotificationItem | null>(null);
  const [pushStatus, setPushStatus] = useState<string>('');
  const [items, setItems] = useState<CustomerNotificationItem[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? (JSON.parse(saved) as CustomerNotificationItem[]) : [];
    } catch {
      return [];
    }
  });
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(enabledKey);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [alertMode, setAlertMode] = useState<AlertMode>(() => {
    try {
      const saved = localStorage.getItem(modeKey);
      if (saved === 'sound' || saved === 'vibrate' || saved === 'mute') return saved;
      return getSavedSoundEnabled() ? 'sound' : 'mute';
    } catch {
      return 'sound';
    }
  });
  const [soundPreset, setSoundPreset] = useState<SoundPresetId>(() => getSavedSoundPreset());
  const [permState, setPermState] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const alertsEnabledRef = useRef(alertsEnabled);
  const alertModeRef = useRef(alertMode);
  const soundPresetRef = useRef(soundPreset);
  const roleRef = useRef(role);
  alertsEnabledRef.current = alertsEnabled;
  alertModeRef.current = alertMode;
  soundPresetRef.current = soundPreset;
  roleRef.current = role;

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(enabledKey, String(alertsEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [alertsEnabled, enabledKey]);

  useEffect(() => {
    saveSoundEnabled(alertMode === 'sound');
    try {
      localStorage.setItem(modeKey, alertMode);
    } catch {
      // Ignore storage errors
    }
  }, [alertMode, modeKey]);

  useEffect(() => {
    saveSoundPreset(soundPreset);
  }, [soundPreset]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items.slice(0, 40)));
    } catch {
      // Ignore storage errors
    }
  }, [items, storageKey]);

  useEffect(() => {
    const onNotify = (e: Event) => {
      const item = (e as CustomEvent<CustomerNotificationItem>).detail;
      if (!item || !alertsEnabledRef.current) return;

      const targetRole = item.role || 'customer';
      if (targetRole !== roleRef.current) return;

      setItems((prev) => [item, ...prev].slice(0, 40));
      setToast(item);
      setTimeout(() => setToast((t) => (t?.id === item.id ? null : t)), 5000);

      if (alertModeRef.current === 'sound') {
        playNotificationSound(soundPresetRef.current);
      } else if (alertModeRef.current === 'vibrate') {
        triggerVibrate();
      }

      if (
        document.hidden &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(item.title, {
            body: item.message,
            icon: '/logo.png',
            badge: '/logo.png',
          });
        } catch {
          // Ignore Notification API errors
        }
      }
    };

    const onClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('rl-notify', onNotify);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('rl-notify', onNotify);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const subscribeToWebPush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushStatus('Background push not supported in this browser.');
      return;
    }

    try {
      const keyRes = await fetch(`${API_BASE_URL}/api/push/public-key`);
      const keyData = await keyRes.json().catch(() => ({}));
      if (!keyRes.ok || !keyData.configured || !keyData.publicKey) {
        setPushStatus('Server push keys not set yet.');
        return;
      }

      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
        });
      }

      const subRes = await fetch(`${API_BASE_URL}/api/push/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription, role }),
      });

      setPushStatus(subRes.ok ? 'Background alerts active!' : 'Could not save push subscription.');
    } catch {
      setPushStatus('Could not connect to push service.');
    }
  };

  const unsubscribeFromWebPush = async () => {
    if (!('serviceWorker' in navigator)) return;
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch(`${API_BASE_URL}/api/push/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => {});
        await subscription.unsubscribe().catch(() => {});
      }
      setPushStatus('');
    } catch {
      // Ignore unsubscribe errors
    }
  };

  const handleToggleAlerts = async () => {
    const next = !alertsEnabled;
    setAlertsEnabled(next);
    if (!next) {
      await unsubscribeFromWebPush();
    } else if (permState === 'granted') {
      await subscribeToWebPush();
    }
  };

  const requestBrowserPermission = async () => {
    if (!('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setPermState(result);
    if (result === 'granted') {
      await subscribeToWebPush();
    }
  };

  const unreadCount = items.filter((i) => !i.read).length;
  const markRead = (id: string) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, read: true } : i)));
  const deleteOne = (id: string) =>
    setItems((prev) => prev.filter((i) => i.id !== id));
  const markAllRead = () => setItems((prev) => prev.map((i) => ({ ...i, read: true })));
  const clearAll = () => setItems([]);

  const bellIcon = !alertsEnabled
    ? '🔕'
    : alertMode === 'sound'
      ? '🔔'
      : alertMode === 'vibrate'
        ? '📳'
        : '🔕';

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={title}
        className="relative bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 p-2.5 rounded-xl text-zinc-200 transition flex items-center justify-center"
      >
        <span className="text-sm leading-none">{bellIcon}</span>
        {alertsEnabled && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-black text-[10px] font-black flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-20 sm:top-12 w-[calc(100vw-1.5rem)] max-w-xs bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl z-50 overflow-hidden">
          <div className="p-3 border-b border-zinc-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">{title}</span>
              <div className="flex gap-2 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-amber-400 hover:underline"
                >
                  Mark all read
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-zinc-500 hover:text-zinc-300"
                >
                  Clear
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleAlerts}
              className={`w-full py-1.5 rounded-lg border text-[10px] font-bold transition ${
                alertsEnabled
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800'
              }`}
            >
              {alertsEnabled ? 'Alerts: ON' : 'Alerts: OFF'}
            </button>

            {alertsEnabled && (
              <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
                {(['sound', 'vibrate', 'mute'] as AlertMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setAlertMode(mode);
                      if (mode === 'sound') playNotificationSound(soundPreset);
                      if (mode === 'vibrate') triggerVibrate();
                    }}
                    className={`py-1.5 rounded-lg border transition capitalize ${
                      alertMode === mode
                        ? 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {mode === 'sound' ? '🔊 Sound' : mode === 'vibrate' ? '📳 Vibrate' : '🔇 Mute'}
                  </button>
                ))}
              </div>
            )}

            {alertsEnabled && alertMode === 'sound' && (
              <div className="flex gap-1.5">
                <select
                  value={soundPreset}
                  onChange={(e) => {
                    const next = e.target.value as SoundPresetId;
                    setSoundPreset(next);
                    playNotificationSound(next);
                  }}
                  aria-label="Notification Sound"
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-[10px] font-bold text-zinc-200 focus:outline-none focus:border-amber-500"
                >
                  {SOUND_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} ({preset.duration})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => playNotificationSound(soundPreset)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] font-bold text-amber-400"
                >
                  Test
                </button>
              </div>
            )}

            {permState === 'default' && alertsEnabled && (
              <button
                type="button"
                onClick={requestBrowserPermission}
                className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-black text-[10px] font-extrabold transition"
              >
                Allow Device Background Alerts
              </button>
            )}

            {permState === 'granted' && alertsEnabled && !pushStatus && (
              <button
                type="button"
                onClick={subscribeToWebPush}
                className="w-full py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-emerald-500/40 text-emerald-400 text-[10px] font-bold transition"
              >
                Enable Closed-Tab Push Sync
              </button>
            )}

            {pushStatus && (
              <p className="text-[10px] font-mono text-emerald-400 text-center">{pushStatus}</p>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-zinc-900">
            {items.length === 0 ? (
              <p className="p-5 text-center text-[11px] text-zinc-500">
                No notifications yet. Live alerts with date &amp; time appear here.
              </p>
            ) : (
              items.map((item) => {
                const icon = NOTIFICATION_DEFAULTS[item.key]?.icon || '🔔';
                return (
                  <div
                    key={item.id}
                    onClick={() => !item.read && markRead(item.id)}
                    className={`p-3 flex gap-2.5 text-xs transition ${
                      item.read ? 'opacity-70' : 'bg-zinc-900/40 cursor-pointer hover:bg-zinc-900/70'
                    }`}
                  >
                    <span className="text-base leading-none shrink-0">{icon}</span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-bold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-zinc-400 leading-snug">{item.message}</p>
                      <p className="text-[9px] font-mono text-zinc-500">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete notification"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteOne(item.id);
                      }}
                      className="text-zinc-600 hover:text-red-400 text-[11px] leading-none self-start p-0.5"
                    >
                      ✕
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {toast && alertsEnabled && (
        <div className="fixed bottom-5 right-4 z-50 max-w-xs w-[calc(100vw-2rem)] bg-zinc-950 border border-amber-500/50 rounded-2xl p-3.5 shadow-2xl flex items-start gap-2.5">
          <span className="text-lg leading-none">
            {NOTIFICATION_DEFAULTS[toast.key]?.icon || '🔔'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white">{toast.title}</p>
            <p className="text-[11px] text-zinc-300 leading-snug">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-zinc-500 hover:text-white text-xs"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};