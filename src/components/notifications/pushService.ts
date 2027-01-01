import type { NotificationRole } from './notificationCatalog';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

const STAFF_TOKEN_KEYS = [
  'rl_staff_token',
  'staff_session_token',
  'waiter_session_token',
  'sessionToken',
];

const getStoredStaffToken = (): string | null => {
  try {
    for (const store of [sessionStorage, localStorage]) {
      for (const key of STAFF_TOKEN_KEYS) {
        const val = store.getItem(key);
        if (val && val.includes('.')) return val;
      }
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (!k) continue;
        const raw = store.getItem(k);
        if (!raw || !raw.startsWith('{')) continue;
        try {
          const parsed = JSON.parse(raw);
          if (typeof parsed?.sessionToken === 'string' && parsed.sessionToken.includes('.')) {
            return parsed.sessionToken;
          }
        } catch {
          // Ignore non-JSON storage entries
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
};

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

export const formatNotificationTime = (iso: string): string => {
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

export const triggerVibrate = () => {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([160, 80, 160]);
    }
  } catch {
    // Ignore unsupported vibration API
  }
};

export const subscribeToWebPush = async (role: NotificationRole): Promise<string> => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'Background push not supported in this browser.';
  }

  try {
    const keyRes = await fetch(`${API_BASE_URL}/api/push/public-key`);
    const keyData = await keyRes.json().catch(() => ({}));
    if (!keyRes.ok || !keyData.configured || !keyData.publicKey) {
      return 'Server push keys not set yet.';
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

    let endpoint = `${API_BASE_URL}/api/push/subscribe`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let credentials: RequestCredentials = 'same-origin';

    if (role === 'admin') {
      endpoint = `${API_BASE_URL}/api/push/subscribe-admin`;
      credentials = 'include';
    } else if (role !== 'customer') {
      const staffToken = getStoredStaffToken();
      if (!staffToken) {
        return 'Sign in as staff first to enable staff alerts.';
      }
      endpoint = `${API_BASE_URL}/api/push/subscribe-staff`;
      headers.Authorization = `Bearer ${staffToken}`;
    }

    const subRes = await fetch(endpoint, {
      method: 'POST',
      headers,
      credentials,
      body: JSON.stringify({ subscription }),
    });

    if (subRes.status === 401 || subRes.status === 403) {
      return 'Please sign in first to enable role alerts.';
    }

    return subRes.ok ? 'Background alerts active!' : 'Could not save push subscription.';
  } catch {
    return 'Could not connect to push service.';
  }
};

export const unsubscribeFromWebPush = async (): Promise<void> => {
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
  } catch {
    // Ignore unsubscribe errors
  }
};