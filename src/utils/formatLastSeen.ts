export type PresenceState = 'online' | 'offline' | 'blocked';

export interface PresenceBadge {
  state: PresenceState;
  label: string;
  detail: string;
}

const ONLINE_WINDOW_MS = 90 * 1000; // 90s (heartbeats fire every 20s)

export function formatStaffPresence(
  lastSeenAt?: string | null,
  isBlocked?: boolean
): PresenceBadge {
  if (isBlocked) {
    return { state: 'blocked', label: 'Blocked', detail: 'Access revoked' };
  }

  if (!lastSeenAt) {
    return { state: 'offline', label: 'Offline', detail: 'Never logged in' };
  }

  const seenDate = new Date(lastSeenAt);
  if (Number.isNaN(seenDate.getTime())) {
    return { state: 'offline', label: 'Offline', detail: 'Last seen unknown' };
  }

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - seenDate.getTime());

  if (diffMs <= ONLINE_WINDOW_MS) {
    return { state: 'online', label: 'Online', detail: 'Active right now' };
  }

  const timeStr = seenDate.toLocaleTimeString('en-KE', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const seenTime = seenDate.getTime();

  if (seenTime >= startOfToday) {
    const minsAgo = Math.floor(diffMs / 60_000);
    if (minsAgo < 2) {
      return { state: 'offline', label: 'Offline', detail: 'Last seen just now' };
    }
    if (minsAgo < 60) {
      return { state: 'offline', label: 'Offline', detail: `Last seen ${minsAgo}m ago` };
    }
    return { state: 'offline', label: 'Offline', detail: `Last seen today at ${timeStr}` };
  }

  if (seenTime >= startOfYesterday) {
    return { state: 'offline', label: 'Offline', detail: `Last seen yesterday at ${timeStr}` };
  }

  const sameYear = seenDate.getFullYear() === now.getFullYear();
  const dateStr = seenDate.toLocaleDateString('en-KE', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });

  return {
    state: 'offline',
    label: 'Offline',
    detail: `Last seen ${dateStr} at ${timeStr}`,
  };
}