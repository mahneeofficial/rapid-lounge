import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export const NetworkStatusToast: React.FC = () => {
  const [status, setStatus] = useState<'online' | 'offline' | 'recovered'>('online');

  useEffect(() => {
    let recoverTimer: number | undefined;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
    }

    const handleOffline = () => {
      if (recoverTimer) window.clearTimeout(recoverTimer);
      setStatus('offline');
    };

    const handleOnline = () => {
      setStatus('recovered');
      recoverTimer = window.setTimeout(() => setStatus('online'), 3000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (recoverTimer) window.clearTimeout(recoverTimer);
    };
  }, []);

  if (status === 'online') return null;

  const isOffline = status === 'offline';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-3 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-bold shadow-2xl backdrop-blur-md transition ${
        isOffline
          ? 'bg-red-950/95 border-red-500/50 text-red-200'
          : 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
      }`}
    >
      {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
      <span>
        {isOffline
          ? 'No internet connection — orders paused until signal returns'
          : 'Back online — ready to continue'}
      </span>
    </div>
  );
};