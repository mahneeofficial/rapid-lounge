import { useState, useEffect, lazy, Suspense } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { MenuSection } from './components/MenuSection';
import { EventsSection } from './components/EventsSection';
import { VipBooking } from './components/VipBooking';
import { CookieBanner } from './components/ui/CookieBanner';
import { Footer } from './components/ui/Footer';
import { WhatsAppHelpButton } from './components/ui/WhatsAppHelpButton';
import { InstallAppBanner } from './components/ui/InstallAppBanner';
import { NetworkStatusToast } from './components/ui/NetworkStatusToast';
import { AppUpdateToast } from './components/ui/AppUpdateToast';
import { RapidAiWidget } from './components/ai/RapidAiWidget';
import type { CartItem } from './components/menu/types';

// Lazy-load heavy portals & secondary modals to reduce initial bundle size
const ManagerModal = lazy(() =>
  import('./components/ManagerModal').then((m) => ({ default: m.ManagerModal }))
);
const WaiterApp = lazy(() =>
  import('./components/waiter/WaiterApp').then((m) => ({ default: m.WaiterApp }))
);
const LiveStreamModal = lazy(() =>
  import('./components/LiveStreamModal').then((m) => ({ default: m.LiveStreamModal }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const NotFound404 = lazy(() =>
  import('./components/admin/NotFound404').then((m) => ({ default: m.NotFound404 }))
);

const SECRET_ADMIN_HASH = '#rl-portal-v829';
const SECRET_WAITER_HASH = '#rl-floor-ops-v901';
const THEME_STORAGE_KEY = 'rl_theme_mode';
const CART_STORAGE_KEY = 'rl_guest_cart';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const VENUE_PHONE = String(import.meta.env.VITE_VENUE_PHONE || '254788652156').replace(/\D/g, '');

export type ThemeMode = 'dark' | 'light' | 'system';

const getInitialTab = (): 'home' | 'menu' | 'events' | 'vip' => {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('table') || params.get('t')) return 'menu';
  } catch {
    // Ignore URL parse errors
  }
  return 'home';
};

export default function App() {
  const [vibeStatus, setVibeStatus] = useState('🔥 Packed & Lit - Doors Open!');
  const [activeTab, setActiveTab] = useState<'home' | 'menu' | 'events' | 'vip'>(getInitialTab);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'dark';
  });

  const [resolvedDark, setResolvedDark] = useState<boolean>(true);

  const [showManagerModal, setShowManagerModal] = useState(false);
  const [showWaiterApp, setShowWaiterApp] = useState(false);
  const [showLiveModal, setShowLiveModal] = useState(false);
  const [legalType, setLegalType] = useState<'privacy' | 'terms' | null>(null);
  const [is404, setIs404] = useState(false);

  // Persist guest cart across refreshes / app switches
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  // Silently wake up backend (Render free tier) while guest browses
  useEffect(() => {
    fetch(`${API_BASE_URL}/healthz`, { method: 'GET', cache: 'no-store' }).catch(() => {});
  }, []);

  // Sync themeMode with system preference
  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage errors
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = themeMode === 'system' ? mediaQuery.matches : themeMode === 'dark';
      setResolvedDark(isDark);
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    };

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [themeMode]);

  // Normalize any tab alias so Hero/child buttons never hit a blank screen
  const handleSetActiveTab = (tab: string) => {
    const normalized = String(tab || '').toLowerCase().trim();
    if (normalized === 'menu' || normalized === 'drinks') {
      setActiveTab('menu');
    } else if (normalized === 'events' || normalized === 'vibe') {
      setActiveTab('events');
    } else if (
      normalized === 'vip' ||
      normalized === 'booking' ||
      normalized === 'reservations' ||
      normalized === 'reserve' ||
      normalized === 'rooms'
    ) {
      setActiveTab('vip');
    } else {
      setActiveTab('home');
    }
  };

  const addToCart = (name: string, price: number, image_url?: string, id?: number) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.name === name);
      if (existing) {
        return prev.map((item) =>
          item.name === name ? { ...item, qty: item.qty + 1, id: id ?? item.id } : item
        );
      }
      return [...prev, { id: id ?? 0, name, price, qty: 1, image_url }];
    });
  };

  const removeFromCart = (name: string) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.name === name);
      if (existing && existing.qty > 1) {
        return prev.map((item) =>
          item.name === name ? { ...item, qty: item.qty - 1 } : item
        );
      }
      return prev.filter((item) => item.name !== name);
    });
  };

  // Keep route active on page refresh & check secret hashes
  useEffect(() => {
    const handleHashChange = () => {
      const currentHash = window.location.hash;

      if (currentHash === SECRET_ADMIN_HASH) {
        setIs404(false);
        setShowWaiterApp(false);
        setShowManagerModal(true);
      } else if (currentHash === SECRET_WAITER_HASH) {
        setIs404(false);
        setShowManagerModal(false);
        setShowWaiterApp(true);
      } else if (
        currentHash === '#admin' ||
        currentHash === '#manager' ||
        currentHash === '#login' ||
        currentHash === '#waiter' ||
        currentHash === '#staff'
      ) {
        setIs404(true);
        setShowManagerModal(false);
        setShowWaiterApp(false);
      } else {
        setIs404(false);
        setShowManagerModal(false);
        setShowWaiterApp(false);
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div
      className={`min-h-screen font-sans selection:bg-amber-500 selection:text-zinc-950 flex flex-col justify-between transition-colors duration-200 ${
        resolvedDark ? 'bg-zinc-950 text-zinc-100' : 'bg-zinc-100 text-zinc-900'
      }`}
    >
      <div className="pb-24 md:pb-0">
        <Navbar
          activeTab={activeTab}
          setActiveTab={handleSetActiveTab}
          cartCount={cartCount}
          vibeStatus={vibeStatus}
          onOpenLiveModal={() => setShowLiveModal(true)}
        />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {is404 ? (
            <Suspense fallback={null}>
              <NotFound404
                onBackHome={() => {
                  window.location.hash = '';
                  setIs404(false);
                  setActiveTab('home');
                }}
              />
            </Suspense>
          ) : (
            <>
              {activeTab === 'home' && <Hero setActiveTab={handleSetActiveTab} />}
              {activeTab === 'menu' && (
                <MenuSection
                  cart={cart}
                  addToCart={addToCart}
                  removeFromCart={removeFromCart}
                />
              )}
              {activeTab === 'events' && (
                <EventsSection setActiveTab={handleSetActiveTab} />
              )}
              {activeTab === 'vip' && (
                <VipBooking
                  cart={cart}
                  addToCart={addToCart}
                  removeFromCart={removeFromCart}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Responsive Footer (Desktop fixed bottom / Mobile swipe-up drawer + Hide confirmation) */}
      <Footer
        onNavigate={handleSetActiveTab}
        onOpenLegal={(type) => setLegalType(type)}
        onOpenLive={() => setShowLiveModal(true)}
      />

      {/* Quick Theme Switcher (Cycles Dark / Light / System) */}
      <button
        type="button"
        onClick={() =>
          setThemeMode((prev) =>
            prev === 'dark' ? 'light' : prev === 'light' ? 'system' : 'dark'
          )
        }
        title={`Theme: ${themeMode} (click to switch)`}
        className="fixed bottom-12 md:bottom-5 left-4 z-40 px-3 py-1.5 rounded-full text-[11px] font-bold border border-zinc-700 bg-zinc-900/90 text-zinc-200 backdrop-blur-md shadow-lg hover:border-amber-500 transition"
      >
        {themeMode === 'dark' ? '🌙 Dark' : themeMode === 'light' ? '☀️ Light' : '💻 System'}
      </button>

      {/* Draggable Rapid AI Concierge */}
      <RapidAiWidget venuePhone={VENUE_PHONE} />

      {/* Floating WhatsApp Quick-Order / Call Waiter Button */}
      <WhatsAppHelpButton venuePhone={VENUE_PHONE} />

      {/* Offline / Back-Online Network Status Toast */}
      <NetworkStatusToast />

      {/* PWA New Version Available Toast */}
      <AppUpdateToast />

      {/* Smart PWA Install Banner (Android / Desktop 1-Tap + iOS 2-Step Guide) */}
      <InstallAppBanner />

      {/* Compliance Cookie Banner */}
      <CookieBanner />

      {/* Lazy-Loaded Modals & Portals */}
      <Suspense fallback={null}>
        {showManagerModal && (
          <ManagerModal
            showManagerModal={showManagerModal}
            setShowManagerModal={setShowManagerModal}
            setVibeStatus={setVibeStatus}
          />
        )}

        {showWaiterApp && (
          <WaiterApp
            isOpen={showWaiterApp}
            onClose={() => {
              window.location.hash = '';
              setShowWaiterApp(false);
            }}
          />
        )}

        {showLiveModal && (
          <LiveStreamModal
            isOpen={showLiveModal}
            onClose={() => setShowLiveModal(false)}
          />
        )}

        {legalType && (
          <LegalModal
            type={legalType}
            onClose={() => setLegalType(null)}
          />
        )}
      </Suspense>
    </div>
  );
}