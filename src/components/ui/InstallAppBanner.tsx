import React, { useEffect, useState } from 'react';
import { Download, Share, X, Smartphone, ExternalLink } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type BrowserName =
  | 'brave'
  | 'edge'
  | 'opera'
  | 'chrome'
  | 'firefox'
  | 'samsung'
  | 'safari'
  | 'in-app'
  | 'browser';

const DISMISS_KEY = 'rl_install_banner_dismissed';

const isRunningStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  const displayModeStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
  return displayModeStandalone || iosStandalone;
};

const detectPlatform = (): { os: 'ios' | 'android' | 'desktop'; browser: BrowserName } => {
  if (typeof window === 'undefined') return { os: 'desktop', browser: 'browser' };
  const ua = window.navigator.userAgent || '';
  const nav = window.navigator as { brave?: { isBrave?: () => Promise<boolean> } };

  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const os: 'ios' | 'android' | 'desktop' = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';

  let browser: BrowserName = 'browser';
  if (/Instagram|FBAN|FBAV|TikTok|BytedanceWebview|WhatsApp|Snapchat/i.test(ua)) {
    browser = 'in-app';
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = 'samsung';
  } else if (/Edg|EdgiOS|EdgA/i.test(ua)) {
    browser = 'edge';
  } else if (/OPR|OPiOS|Opera/i.test(ua)) {
    browser = 'opera';
  } else if (Boolean(nav.brave) || /Brave/i.test(ua)) {
    browser = 'brave';
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browser = 'firefox';
  } else if (/CriOS|Chrome/i.test(ua)) {
    browser = 'chrome';
  } else if (/Safari/i.test(ua)) {
    browser = 'safari';
  }

  return { os, browser };
};

const getManualSteps = (os: 'ios' | 'android' | 'desktop', browser: BrowserName): string[] => {
  if (browser === 'in-app') {
    return [
      'Tap the ⋮ or ••• menu in the top-right corner.',
      `Choose "Open in ${os === 'ios' ? 'Safari' : 'Chrome / browser'}" to install the app.`,
    ];
  }
  if (os === 'ios') {
    if (browser === 'brave' || browser === 'firefox') {
      return [
        `Copy this page link and open it in Safari or Chrome (${browser === 'brave' ? 'Brave' : 'Firefox'} on iOS does not support full app install).`,
        'Then tap Share → Add to Home Screen → Add.',
      ];
    }
    return [
      'Tap the Share button in the address bar / menu (or ••• → Share).',
      'Scroll down and choose "Add to Home Screen", then tap Add.',
    ];
  }
  if (os === 'android') {
    if (browser === 'firefox') {
      return ['Tap the ⋮ menu in Firefox.', 'Choose "Install" or "Add app to Home screen".'];
    }
    return ['Tap the browser menu (⋮).', 'Choose "Install app" or "Add to Home screen".'];
  }
  return ['Click the install icon in your address bar (or browser menu).', 'Confirm "Install Rapid Lounge".'];
};

export const InstallAppBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [platform, setPlatform] = useState<{ os: 'ios' | 'android' | 'desktop'; browser: BrowserName }>({
    os: 'desktop',
    browser: 'browser',
  });
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isRunningStandalone()) return;
    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      // Ignore storage errors
    }

    const detected = detectPlatform();
    setPlatform(detected);

    // Real Brave check (Brave strips "Brave" from UA in some builds)
    const nav = window.navigator as { brave?: { isBrave?: () => Promise<boolean> } };
    if (nav.brave?.isBrave) {
      nav.brave
        .isBrave()
        .then((isBrave) => {
          if (isBrave) setPlatform((prev) => ({ ...prev, browser: 'brave' }));
        })
        .catch(() => {});
    }

    if (detected.os === 'ios' || detected.browser === 'in-app' || detected.browser === 'firefox' || detected.browser === 'samsung') {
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

  const handleAction = async () => {
    // Always use native 1-tap prompt when browser supports it (even in DevTools mobile view)
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') setVisible(false);
      setDeferredPrompt(null);
      return;
    }
    setShowSteps((prev) => !prev);
  };

  if (!visible) return null;

  const canOneTap = Boolean(deferredPrompt);
  const steps = getManualSteps(platform.os, platform.browser);
  const browserLabel =
    platform.browser === 'in-app'
      ? 'In-App Browser'
      : platform.browser.charAt(0).toUpperCase() + platform.browser.slice(1);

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
                {canOneTap
                  ? `1-tap install on ${browserLabel} (~1 MB, instant updates).`
                  : `Detected ${browserLabel} • Fast ~1 MB app, zero Play Store download.`}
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

          {!canOneTap && showSteps && (
            <div className="mt-2.5 rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-[11px] text-zinc-300 space-y-1.5">
              {steps.map((step, i) => (
                <p key={i} className="leading-snug">
                  <span className="font-bold text-amber-400">{i + 1}.</span> {step}
                </p>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              onClick={handleAction}
              className="flex-1 flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-black font-bold text-[11px] py-2 px-3 rounded-xl transition"
            >
              {canOneTap ? (
                <>
                  <Download className="w-3.5 h-3.5" />
                  Install App
                </>
              ) : platform.browser === 'in-app' ? (
                <>
                  <ExternalLink className="w-3.5 h-3.5" />
                  {showSteps ? 'Hide Steps' : 'How to Open'}
                </>
              ) : (
                <>
                  <Share className="w-3.5 h-3.5" />
                  {showSteps ? 'Hide Steps' : 'How to Install'}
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