import React, { useState, useRef, useEffect } from 'react';
import {
  LIVE_LINKS_STORAGE_KEY,
  type StoredLiveConfig,
} from '../admin/LiveSettingsTab';
import { useAppLanguage } from '../../utils/i18n';

interface FooterProps {
  onNavigate: (tab: 'home' | 'menu' | 'events' | 'vip') => void;
  onOpenLegal: (type: 'privacy' | 'terms') => void;
  onOpenLive: () => void;
}

const HIDE_FOOTER_KEY = 'rl_footer_hidden';
const INSTALL_DISMISS_KEY = 'rl_install_banner_dismissed';

const DEFAULT_SOCIAL_LINKS = {
  instagram: 'https://www.instagram.com/rapidloungevoi/',
  facebook: 'https://www.facebook.com/rapidloungevoi',
  tiktok: 'https://www.tiktok.com/@rapidloungevoi',
};

export const Footer: React.FC<FooterProps> = ({
  onNavigate,
  onOpenLegal,
  onOpenLive,
}) => {
  const { t } = useAppLanguage();
  const [permanentlyHidden, setPermanentlyHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_FOOTER_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showConfirm, setShowConfirm] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [socialLinks, setSocialLinks] = useState(DEFAULT_SOCIAL_LINKS);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    const syncLinks = (cfg?: StoredLiveConfig) => {
      try {
        const saved: StoredLiveConfig =
          cfg || JSON.parse(localStorage.getItem(LIVE_LINKS_STORAGE_KEY) || '{}');
        setSocialLinks({
          instagram: saved.instagram?.trim() || DEFAULT_SOCIAL_LINKS.instagram,
          facebook: saved.facebook?.trim() || DEFAULT_SOCIAL_LINKS.facebook,
          tiktok: saved.tiktok?.trim() || DEFAULT_SOCIAL_LINKS.tiktok,
        });
      } catch {
        setSocialLinks(DEFAULT_SOCIAL_LINKS);
      }
    };

    syncLinks();

    const onLiveChange = (e: Event) => {
      const custom = e as CustomEvent<StoredLiveConfig>;
      syncLinks(custom.detail);
    };
    window.addEventListener('rl-live-status-change', onLiveChange);
    return () => window.removeEventListener('rl-live-status-change', onLiveChange);
  }, []);

  const handleConfirmHide = () => {
    try {
      localStorage.setItem(HIDE_FOOTER_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
    setPermanentlyHidden(true);
    setShowConfirm(false);
    setMobileOpen(false);
  };

  const handleOpenInstall = () => {
    try {
      localStorage.removeItem(INSTALL_DISMISS_KEY);
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('rl-open-install-banner'));
    setMobileOpen(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;
    if (deltaY > 40) {
      setMobileOpen(true);
    } else if (deltaY < -40) {
      setMobileOpen(false);
    }
    touchStartY.current = null;
  };

  if (permanentlyHidden) return null;

  const footerContent = (
    <div className="max-w-7xl mx-auto px-6 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-left text-xs">
      <div className="space-y-3">
        <div>
          <h4 className="font-serif font-black text-white text-base tracking-wide">
            RAPID LOUNGE <span className="text-amber-400">VOI</span>
          </h4>
          <p className="text-[11px] text-amber-400 font-semibold italic mt-0.5">
            {t('footerTagline')}
          </p>
        </div>
        <p className="text-zinc-400 leading-relaxed">{t('footerDesc')}</p>
        <div className="space-y-1 text-zinc-400 font-mono text-[11px]">
          <p>📍 {t('footerAddress')}</p>
          <p>💳 {t('footerTill')}</p>
        </div>
      </div>

      <div className="space-y-2.5">
        <h5 className="text-[11px] font-mono font-bold text-white uppercase tracking-wider">
          {t('footerQuickLinks')}
        </h5>
        <ul className="space-y-2 text-zinc-400">
          <li>
            <button
              type="button"
              onClick={() => {
                onNavigate('home');
                setMobileOpen(false);
              }}
              className="hover:text-amber-400 transition"
            >
              {t('footerLinkHome')}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                onNavigate('menu');
                setMobileOpen(false);
              }}
              className="hover:text-amber-400 transition"
            >
              {t('footerLinkMenu')}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                onNavigate('events');
                setMobileOpen(false);
              }}
              className="hover:text-amber-400 transition"
            >
              {t('footerLinkEvents')}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                onNavigate('vip');
                setMobileOpen(false);
              }}
              className="hover:text-amber-400 transition"
            >
              {t('footerLinkVip')}
            </button>
          </li>
        </ul>
      </div>

      <div className="space-y-2.5">
        <h5 className="text-[11px] font-mono font-bold text-white uppercase tracking-wider">
          {t('footerConnect')}
        </h5>
        <ul className="space-y-2 text-zinc-400">
          <li>
            <button
              type="button"
              onClick={handleOpenInstall}
              className="hover:text-amber-400 font-semibold text-amber-400/90 transition"
            >
              📲 Install App
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                onOpenLive();
                setMobileOpen(false);
              }}
              className="hover:text-red-400 transition"
            >
              🔴 {t('footerWatchLive')}
            </button>
          </li>
          <li>
            <a
              href={socialLinks.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-amber-400 transition"
            >
              Instagram (@rapidloungevoi)
            </a>
          </li>
          <li>
            <a
              href={socialLinks.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-amber-400 transition"
            >
              Facebook (Rapid Lounge Voi)
            </a>
          </li>
          <li>
            <a
              href={socialLinks.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-amber-400 transition"
            >
              TikTok (@rapidloungevoi)
            </a>
          </li>
        </ul>
      </div>

      <div className="space-y-2.5">
        <h5 className="text-[11px] font-mono font-bold text-white uppercase tracking-wider">
          {t('footerLegal')}
        </h5>
        <ul className="space-y-2 text-zinc-400">
          <li>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-amber-400 transition"
            >
              {t('footerPrivacy')}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-amber-400 transition"
            >
              {t('footerTerms')}
            </button>
          </li>
          <li className="pt-2">
            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              className="px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white text-[11px] font-semibold transition"
            >
              {t('footerHideBtn')}
            </button>
          </li>
        </ul>
      </div>
    </div>
  );

  return (
    <>
      <footer className="hidden md:block border-t border-zinc-900 bg-zinc-950/90 mt-16">
        {footerContent}
        <div className="border-t border-zinc-900 py-4 px-6 text-center text-[11px] text-zinc-500">
          {t('footerRights')}
        </div>
      </footer>

      <div
        className="md:hidden fixed inset-x-0 bottom-0 z-30 transition-transform duration-300 ease-out"
        style={{
          transform: mobileOpen ? 'translateY(0)' : 'translateY(calc(100% - 34px))',
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="w-full h-[34px] bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800 flex flex-col items-center justify-center gap-1 rounded-t-2xl shadow-2xl"
          aria-label={mobileOpen ? t('footerSwipeHide') : t('footerSwipeShow')}
        >
          <span className="w-10 h-1 rounded-full bg-zinc-600" />
          <span className="text-[9px] font-mono text-zinc-400 uppercase tracking-wider">
            {mobileOpen ? t('footerSwipeHide') : t('footerSwipeShow')}
          </span>
        </button>

        <div className="bg-zinc-950 border-t border-zinc-800 max-h-[65vh] overflow-y-auto">
          {footerContent}
          <div className="border-t border-zinc-900 py-3 px-4 text-center text-[10px] text-zinc-500">
            {t('footerRights')}
          </div>
        </div>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-sm w-full p-6 space-y-4 text-center shadow-2xl">
            <h4 className="text-sm font-bold text-white">{t('footerConfirmTitle')}</h4>
            <p className="text-xs text-zinc-400">{t('footerConfirmMsg')}</p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmHide}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black text-xs font-bold transition"
              >
                {t('yesHideIt')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};