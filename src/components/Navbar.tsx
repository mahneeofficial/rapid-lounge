import React, { useState, useEffect, useRef } from 'react';
import logoImg from '../assets/logo.webp';
import { supabase } from '../supabaseClient';
import {
  LIVE_LINKS_STORAGE_KEY,
  type StoredLiveConfig,
} from './admin/LiveSettingsTab';
import { NotificationBell } from './notifications/NotificationBell';
import { emitCustomerNotification } from './notifications/notificationCatalog';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  cartCount: number;
  vibeStatus: string;
  onOpenLiveModal: () => void;
}

export type AppLanguage = 'EN' | 'SW' | 'FR' | 'DE';
export type AppCurrency = 'KES' | 'USD' | 'EUR' | 'GBP';

const LANG_KEY = 'rl_language';
const CURRENCY_KEY = 'rl_currency';
const VIBE_STORAGE_KEY = 'rl_vibe_status';

const NAV_LABELS: Record<AppLanguage, Record<string, string>> = {
  EN: { home: 'Home', menu: 'Menu & Prices', events: 'Weekly Vibe', vip: 'VIP Booking' },
  SW: { home: 'Nyumbani', menu: 'Menyu & Bei', events: 'Ratiba ya Wiki', vip: 'Weka VIP' },
  FR: { home: 'Accueil', menu: 'Menu & Prix', events: 'Ambiance', vip: 'Réserver VIP' },
  DE: { home: 'Start', menu: 'Menü & Preise', events: 'Events', vip: 'VIP Buchen' },
};

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  cartCount,
  vibeStatus,
  onOpenLiveModal,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [liveBannerText, setLiveBannerText] = useState('🔴 LIVE NOW — Watch Rapid Lounge Voi!');
  const [syncedVibe, setSyncedVibe] = useState<string>(() => {
    try {
      return localStorage.getItem(VIBE_STORAGE_KEY) || vibeStatus;
    } catch {
      return vibeStatus;
    }
  });

  const prevLiveRef = useRef<boolean | null>(null);
  const prevVibeRef = useRef<string | null>(null);

  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'EN' || saved === 'SW' || saved === 'FR' || saved === 'DE') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'EN';
  });

  const [currency, setCurrency] = useState<AppCurrency>(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_KEY);
      if (saved === 'KES' || saved === 'USD' || saved === 'EUR' || saved === 'GBP') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'KES';
  });

  useEffect(() => {
    if (vibeStatus) setSyncedVibe(vibeStatus);
  }, [vibeStatus]);

  useEffect(() => {
    const fetchVibeAndLive = () => {
      if (document.hidden) return;

      supabase
        .from('lounge_status')
        .select('status_text')
        .eq('id', 1)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.status_text) {
            if (prevVibeRef.current && prevVibeRef.current !== data.status_text) {
              emitCustomerNotification('vibe_banner_updated', data.status_text);
            }
            prevVibeRef.current = data.status_text;
            setSyncedVibe(data.status_text);
            try {
              localStorage.setItem(VIBE_STORAGE_KEY, data.status_text);
            } catch {
              // Ignore storage errors
            }
          }
        });

      supabase
        .from('lounge_settings')
        .select('setting_value')
        .eq('setting_key', 'is_live_active')
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            const nextLive = data.setting_value === 'true';
            if (prevLiveRef.current === false && nextLive) {
              emitCustomerNotification('lounge_went_live', 'Live stream just started! Tap Watch Live.');
            }
            prevLiveRef.current = nextLive;
            setIsLive(nextLive);
          }
        });
    };

    try {
      const saved: StoredLiveConfig = JSON.parse(
        localStorage.getItem(LIVE_LINKS_STORAGE_KEY) || '{}'
      );
      if (typeof saved.isLive === 'boolean') setIsLive(saved.isLive);
      if (saved.bannerText) setLiveBannerText(saved.bannerText);
    } catch {
      // Ignore parse errors
    }

    fetchVibeAndLive();
    // Poll every 60s instead of 10s to cut Supabase requests & save guest data
    const poll = setInterval(() => {
      if (document.hidden) return;
      fetchVibeAndLive();
    }, 60000);

    const onVisibility = () => {
      if (!document.hidden) fetchVibeAndLive();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onLiveEvent = (e: Event) => {
      const custom = e as CustomEvent<StoredLiveConfig>;
      if (custom.detail) {
        if (typeof custom.detail.isLive === 'boolean') {
          if (prevLiveRef.current === false && custom.detail.isLive) {
            emitCustomerNotification('lounge_went_live', custom.detail.bannerText || 'Rapid Lounge is live now!');
          }
          prevLiveRef.current = custom.detail.isLive;
          setIsLive(custom.detail.isLive);
        }
        if (custom.detail.bannerText) setLiveBannerText(custom.detail.bannerText);
      }
    };
    const onVibeEvent = (e: Event) => {
      const custom = e as CustomEvent<string>;
      if (custom.detail) {
        setSyncedVibe(custom.detail);
        try {
          localStorage.setItem(VIBE_STORAGE_KEY, custom.detail);
        } catch {
          // Ignore storage errors
        }
      }
    };

    window.addEventListener('rl-live-status-change', onLiveEvent);
    window.addEventListener('rl-vibe-status-change', onVibeEvent);
    window.addEventListener('rl-vibe-change', onVibeEvent);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('rl-live-status-change', onLiveEvent);
      window.removeEventListener('rl-vibe-status-change', onVibeEvent);
      window.removeEventListener('rl-vibe-change', onVibeEvent);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_KEY, language);
      window.dispatchEvent(new CustomEvent('rl-language-change', { detail: language }));
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(CURRENCY_KEY, currency);
      window.dispatchEvent(new CustomEvent('rl-currency-change', { detail: currency }));
    } catch {
      // Ignore storage errors
    }
  }, [currency]);

  const labels = NAV_LABELS[language];

  const navLinks = [
    { id: 'home', label: labels.home },
    { id: 'menu', label: labels.menu },
    { id: 'events', label: labels.events },
    { id: 'vip', label: labels.vip },
  ];

  const displayVibe = syncedVibe || vibeStatus;

  return (
    <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-xl border-b border-zinc-800/80 transition-all">
      {isLive && (
        <button
          type="button"
          onClick={onOpenLiveModal}
          className="w-full bg-gradient-to-r from-red-700 via-red-600 to-red-700 hover:opacity-95 text-white text-[11px] font-extrabold py-1.5 px-4 flex items-center justify-center gap-2 transition"
        >
          <span className="w-2 h-2 rounded-full bg-white animate-ping" />
          <span className="truncate">{liveBannerText}</span>
          <span className="underline whitespace-nowrap">Watch Live ➔</span>
        </button>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-3">
        <div
          className="flex items-center gap-3 cursor-pointer shrink-0"
          onClick={() => setActiveTab('home')}
        >
          {!logoError ? (
            <img
              src={logoImg}
              alt="Rapid Lounge Voi Logo"
              onError={() => setLogoError(true)}
              className="w-12 h-12 rounded-2xl object-cover border border-amber-500/40 shadow-lg shadow-amber-500/20 bg-black"
            />
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/20 text-black font-serif font-black text-xl tracking-tighter">
              RL
            </div>
          )}

          <div>
            <h1 className="font-serif font-black text-white text-sm sm:text-lg tracking-wide flex items-center gap-2">
              RAPID LOUNGE{' '}
              <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-md font-mono font-bold">
                VOI
              </span>
            </h1>
            <p className="text-[10px] sm:text-[11px] text-amber-400 font-semibold italic tracking-tight">
              Sherehe Lazima!
            </p>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1 bg-zinc-900/60 border border-zinc-800/80 p-1.5 rounded-2xl">
          {navLinks.map((link) => {
            const isActive = activeTab === link.id;
            return (
              <button
                key={link.id}
                onClick={() => setActiveTab(link.id)}
                className={`px-4 lg:px-5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ${
                  isActive
                    ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20 font-extrabold'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as AppLanguage)}
              aria-label="Select Language"
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2 text-[11px] font-bold text-zinc-200 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="EN">🇬🇧 EN</option>
              <option value="SW">🇰🇪 SW</option>
              <option value="FR">🇫🇷 FR</option>
              <option value="DE">🇩🇪 DE</option>
            </select>

            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as AppCurrency)}
              aria-label="Select Currency"
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2 text-[11px] font-bold text-amber-400 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="KES">KES</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </select>
          </div>

          <button
            onClick={onOpenLiveModal}
            className={`hidden lg:flex items-center gap-2 px-3.5 py-2 rounded-xl text-[11px] font-bold border transition ${
              isLive
                ? 'bg-red-600/20 hover:bg-red-600/30 border-red-500/50 text-red-300'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-amber-400'
            }`}
            title={isLive ? 'Stream is live! Click to watch' : 'Broadcast is offline'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isLive ? 'bg-red-500 animate-pulse' : 'bg-emerald-500'
              }`}
            />
            <span className="max-w-[160px] truncate">
              {isLive ? 'LIVE NOW • Watch' : displayVibe}
            </span>
          </button>

          <NotificationBell />

          {cartCount > 0 && (
            <button
              onClick={() => setActiveTab('menu')}
              className="relative bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 px-3.5 py-2.5 rounded-xl text-xs font-bold text-amber-400 flex items-center gap-1.5 transition"
            >
              <span>🛒</span>
              <span className="hidden sm:inline">Cart</span>
              <span className="w-5 h-5 rounded-full bg-amber-500 text-black font-black text-[10px] flex items-center justify-center">
                {cartCount}
              </span>
            </button>
          )}

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden bg-zinc-900 border border-zinc-800 p-2.5 rounded-xl text-zinc-300"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden bg-zinc-950 border-b border-zinc-800 p-4 space-y-2.5">
          <button
            onClick={() => {
              onOpenLiveModal();
              setMobileMenuOpen(false);
            }}
            className={`w-full text-left px-4 py-3 rounded-xl text-xs font-bold border flex items-center gap-2 ${
              isLive
                ? 'bg-red-600/20 border-red-500/50 text-red-300'
                : 'bg-zinc-900 border-zinc-700 text-amber-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isLive ? 'bg-red-500 animate-pulse' : 'bg-emerald-500'
              }`}
            />
            <span>{isLive ? 'LIVE NOW • Watch Stream' : displayVibe}</span>
          </button>

          {navLinks.map((link) => (
            <button
              key={link.id}
              onClick={() => {
                setActiveTab(link.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-4 py-3 rounded-xl text-xs font-bold ${
                activeTab === link.id ? 'bg-amber-500 text-black' : 'text-zinc-300 bg-zinc-900/50'
              }`}
            >
              {link.label}
            </button>
          ))}

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as AppLanguage)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs font-bold text-zinc-200"
            >
              <option value="EN">🇬🇧 English</option>
              <option value="SW">🇰🇪 Kiswahili</option>
              <option value="FR">🇫🇷 Français</option>
              <option value="DE">🇩🇪 Deutsch</option>
            </select>

            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as AppCurrency)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs font-bold text-amber-400"
            >
              <option value="KES">KES (KSh)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
        </div>
      )}
    </header>
  );
};