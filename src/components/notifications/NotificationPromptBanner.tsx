import React, { useState } from 'react';
import type { NotificationRole } from './notificationCatalog';

interface NotificationPromptBannerProps {
  role: NotificationRole;
  visible: boolean;
  onEnable: () => Promise<void>;
}

export const NotificationPromptBanner: React.FC<NotificationPromptBannerProps> = ({
  role,
  visible,
  onEnable,
}) => {
  const dismissKey = `rl_push_prompt_dismissed_${role}_v1`;
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(dismissKey) === 'true';
    } catch {
      return false;
    }
  });
  const [enabling, setEnabling] = useState(false);

  if (!visible || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(dismissKey, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const handleEnable = async () => {
    setEnabling(true);
    try {
      await onEnable();
    } finally {
      setEnabling(false);
    }
  };

  const subtitle =
    role === 'customer'
      ? 'Get instant order status, M-Pesa & event alerts.'
      : 'Get instant order & shift alerts even when locked.';

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-md bg-zinc-950/95 backdrop-blur-md border border-amber-500/40 rounded-2xl p-3.5 shadow-2xl shadow-black/60 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-xl shrink-0">🔔</span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-white">Enable live alerts?</p>
          <p className="text-[11px] text-zinc-400 truncate">{subtitle}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleDismiss}
          className="text-[11px] font-bold text-zinc-400 hover:text-white px-2 py-1.5"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={handleEnable}
          disabled={enabling}
          className="bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black text-xs font-extrabold px-3.5 py-2 rounded-xl transition"
        >
          {enabling ? 'Turning on...' : 'Allow'}
        </button>
      </div>
    </div>
  );
};