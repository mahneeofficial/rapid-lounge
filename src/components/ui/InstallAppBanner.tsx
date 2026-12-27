import React, { useEffect, useState } from 'react';
import { Download, Share, X, Smartphone } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'rl_install_banner_dismissed';

const isRunningStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  const displayModeStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
  return displayModeStandalone || iosStandalone;
};

const detectIos = (): boolean => {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIosDevice = /iPhone|iPad|iPod/i.test(ua);
  const isIpadOs = window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return isIosDevice || isIpadOs;
};

export const InstallAppBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosSteps, setShowIosSteps] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isRunningStandalone()) return;

    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      // Ignore storage errors
    }

    const ios = detectIos();
    setIsIos(ios);

    if (ios) {
      setVisible(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const handleAppInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
      try {
        localStorage.setItem(DISMISS_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (isIos) {
      setShowIosSteps((prev) => !prev);
      return;
    }

    if (!deferredPrompt) return;

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setVisible(false);
    }
    setDeferredPrompt(null);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Install Rapid Lounge App"
      className="fixed top-20 left-3 right-3 sm:top-auto sm:left-auto sm:bottom-20 sm:right-6 sm:w-80 z-40 rounded-2xl border border-amber-500/40 bg-zinc-950/95 backdrop-blur-md shadow-2xl p-3.5 text-zinc-100"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
          <Smartphone className="w-5 h-5" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-white leading-tight">Install Rapid Lounge App</p>
              <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                {isIos
                  ? 'Add to Home Screen for instant alerts & faster access.'
                  : 'One-tap access & live order notifications.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install prompt"
              className="text-zinc-500 hover:text-white transition p-0.5 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {showIosSteps && isIos && (
            <div className="mt-2.5 rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-[11px] text-zinc-300 space-y-1">
              <p className="flex items-center gap-1.5">
                <span className="font-bold text-amber-400">1.</span> Tap the{' '}
                <Share className="w-3.5 h-3.5 inline text-amber-400" /> <strong>Share</strong> button in Safari.
              </p>
              <p>
                <span className="font-bold text-amber-400">2.</span> Choose{' '}
                <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              onClick={handleInstallClick}
              className="flex-1 flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-black font-bold text-[11px] py-2 px-3 rounded-xl transition"
            >
              {isIos ? (
                <>
                  <Share className="w-3.5 h-3.5" />
                  {showIosSteps ? 'Hide Steps' : 'How to Install'}
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  Install App
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-semibold text-zinc-300 transition"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};