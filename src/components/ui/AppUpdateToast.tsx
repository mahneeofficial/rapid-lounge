import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

export const AppUpdateToast: React.FC = () => {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    let registration: ServiceWorkerRegistration | undefined;
    let updateInterval: number | undefined;

    const watchRegistration = (reg: ServiceWorkerRegistration) => {
      registration = reg;

      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(reg.waiting);
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;

        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(newWorker);
            setDismissed(false);
          }
        });
      });

      updateInterval = window.setInterval(() => {
        reg.update().catch(() => {});
      }, 30 * 60 * 1000);
    };

    navigator.serviceWorker
      .register('/sw.js')
      .then(watchRegistration)
      .catch(() => {});

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && registration) {
        registration.update().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (updateInterval) window.clearInterval(updateInterval);
    };
  }, []);

  if (!waitingWorker || dismissed) return null;

  const handleReload = () => {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-6 sm:w-80 z-50 rounded-2xl border border-amber-500/50 bg-zinc-950/95 backdrop-blur-md shadow-2xl p-3.5 text-zinc-100"
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
          <RefreshCw className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-white leading-tight">Update Available</p>
          <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
            A newer version of Rapid Lounge is ready.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReload}
          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-bold text-[11px] transition shrink-0"
        >
          Reload
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss update notification"
          className="text-zinc-500 hover:text-white transition p-0.5 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};