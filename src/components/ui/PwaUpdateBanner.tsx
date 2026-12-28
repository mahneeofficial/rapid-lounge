import React, { useEffect, useState } from 'react';

export const PwaUpdateBanner: React.FC = () => {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    let updateInterval: number | undefined;

    const watchRegistration = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(reg.waiting);
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;

        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(newWorker);
          }
        });
      });

      // Periodically check for new Vercel deployments on open staff terminals
      updateInterval = window.setInterval(() => {
        if (!document.hidden) {
          reg.update().catch(() => {});
        }
      }, 30 * 60 * 1000);
    };

    navigator.serviceWorker.ready.then(watchRegistration).catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      if (updateInterval) window.clearInterval(updateInterval);
    };
  }, []);

  if (!waitingWorker) return null;

  const handleUpdateNow = () => {
    setReloading(true);
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-2rem)] max-w-md bg-zinc-950 border border-amber-500/50 rounded-2xl p-3.5 shadow-2xl shadow-black/60 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-bold text-white">New update available</p>
        <p className="text-[11px] text-zinc-400">
          Refresh to load the latest version of Rapid Lounge Voi.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setWaitingWorker(null)}
          className="text-[11px] font-bold text-zinc-400 hover:text-white px-2 py-1.5"
        >
          Later
        </button>
        <button
          type="button"
          onClick={handleUpdateNow}
          disabled={reloading}
          className="bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black text-xs font-extrabold px-3.5 py-2 rounded-xl transition"
        >
          {reloading ? 'Updating...' : 'Refresh'}
        </button>
      </div>
    </div>
  );
};