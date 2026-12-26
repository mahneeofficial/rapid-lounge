import React, { useState, useEffect, useRef } from 'react';
import {
  NOTIFICATION_DEFAULTS,
  type CustomerNotificationItem,
} from './notificationCatalog';

const STORAGE_KEY = 'rl_guest_notifications_v1';
const PREFS_KEY = 'rl_guest_notify_prefs_v1';

interface NotifyPrefs {
  enabled: boolean;
  soundEnabled: boolean;
}

const playChime = (tone: CustomerNotificationItem['tone']) => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(
      tone === 'success' ? 660 : tone === 'live' ? 740 : tone === 'warning' ? 420 : 520,
      ctx.currentTime
    );
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Browser blocked autoplay before interaction
  }
};

export const NotificationBell: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<CustomerNotificationItem | null>(null);
  const [items, setItems] = useState<CustomerNotificationItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CustomerNotificationItem[]) : [];
    } catch {
      return [];
    }
  });
  const [prefs, setPrefs] = useState<NotifyPrefs>(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) return JSON.parse(saved) as NotifyPrefs;
    } catch {
      // Ignore storage errors
    }
    return { enabled: true, soundEnabled: true };
  });
  const [permState, setPermState] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }, [prefs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
    } catch {
      // Ignore storage errors
    }
  }, [items]);

  useEffect(() => {
    const onNotify = (e: Event) => {
      const item = (e as CustomEvent<CustomerNotificationItem>).detail;
      if (!item || !prefsRef.current.enabled) return;

      setItems((prev) => [item, ...prev].slice(0, 40));
      setToast(item);
      setTimeout(() => setToast((t) => (t?.id === item.id ? null : t)), 5000);

      if (prefsRef.current.soundEnabled) playChime(item.tone);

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

  const requestBrowserPermission = async () => {
    if (!('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setPermState(result);
  };

  const unreadCount = items.filter((i) => !i.read).length;

  const markAllRead = () => setItems((prev) => prev.map((i) => ({ ...i, read: true })));
  const clearAll = () => setItems([]);

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 p-2.5 rounded-xl text-zinc-200 transition flex items-center justify-center"
      >
        <span className="text-sm leading-none">
          {!prefs.enabled ? '🔕' : prefs.soundEnabled ? '🔔' : '🔕'}
        </span>
        {prefs.enabled && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-black text-[10px] font-black flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-20 sm:top-12 w-[calc(100vw-1.5rem)] max-w-xs bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl z-50 overflow-hidden">
          <div className="p-3 border-b border-zinc-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Notifications</span>
              <div className="flex gap-2 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-amber-400 hover:underline"
                >
                  Mark read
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

            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, enabled: !p.enabled }))}
                className={`py-1.5 rounded-lg border transition ${
                  prefs.enabled
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                }`}
              >
                {prefs.enabled ? 'Alerts: ON' : 'Alerts: OFF'}
              </button>
              <button
                type="button"
                disabled={!prefs.enabled}
                onClick={() => setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
                className={`py-1.5 rounded-lg border transition disabled:opacity-40 ${
                  prefs.soundEnabled
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                }`}
              >
                {prefs.soundEnabled ? 'Sound: ON' : 'Sound: Muted'}
              </button>
            </div>

            {permState === 'default' && prefs.enabled && (
              <button
                type="button"
                onClick={requestBrowserPermission}
                className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-black text-[10px] font-extrabold transition"
              >
                Allow Device Background Alerts
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-zinc-900">
            {items.length === 0 ? (
              <p className="p-5 text-center text-[11px] text-zinc-500">
                No notifications yet. Live order, payment &amp; lounge alerts appear here.
              </p>
            ) : (
              items.map((item) => {
                const icon = NOTIFICATION_DEFAULTS[item.key]?.icon || '🔔';
                return (
                  <div
                    key={item.id}
                    className={`p-3 flex gap-2.5 text-xs ${
                      item.read ? 'opacity-70' : 'bg-zinc-900/40'
                    }`}
                  >
                    <span className="text-base leading-none shrink-0">{icon}</span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-zinc-400 leading-snug">{item.message}</p>
                      <p className="text-[9px] font-mono text-zinc-600">
                        {new Date(item.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {toast && prefs.enabled && (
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