import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import {
  CURRENCY_RATES,
  PROMO_STORAGE_KEY,
  type AppCurrency,
  type HappyHourPromo,
  type MenuItem,
} from './types';

const PROMO_SETTING_KEY = 'happy_hour_promo';

export function useMenuData() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [currency, setCurrency] = useState<AppCurrency>(() => {
    try {
      const saved = localStorage.getItem('rl_currency');
      if (saved === 'KES' || saved === 'USD' || saved === 'EUR' || saved === 'GBP') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'KES';
  });

  const [promo, setPromo] = useState<HappyHourPromo | null>(null);
  const [promoCountdown, setPromoCountdown] = useState('');

  useEffect(() => {
    fetchLiveMenu();
    fetchRemotePromo();

    const handleCurrencyChange = (e: Event) => {
      const custom = e as CustomEvent<AppCurrency>;
      if (custom.detail) setCurrency(custom.detail);
    };
    const handlePromoChange = (e: Event) => {
      const custom = e as CustomEvent<HappyHourPromo | null>;
      setPromo(custom.detail || null);
    };

    window.addEventListener('rl-currency-change', handleCurrencyChange);
    window.addEventListener('rl-promo-change', handlePromoChange);

    try {
      const rawPromo = localStorage.getItem(PROMO_STORAGE_KEY);
      if (rawPromo) setPromo(JSON.parse(rawPromo));
    } catch {
      setPromo(null);
    }

    const promoPoll = window.setInterval(fetchRemotePromo, 60000);

    return () => {
      window.removeEventListener('rl-currency-change', handleCurrencyChange);
      window.removeEventListener('rl-promo-change', handlePromoChange);
      window.clearInterval(promoPoll);
    };
  }, []);

  useEffect(() => {
    if (!promo?.active || !promo.endsAt) {
      setPromoCountdown('');
      return;
    }

    const updateTimer = () => {
      const diff = new Date(promo.endsAt).getTime() - Date.now();
      if (diff <= 0) {
        setPromoCountdown('');
        return;
      }
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setPromoCountdown(
        `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
      );
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [promo]);

  const fetchLiveMenu = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('menu_items')
        .select('*')
        .order('id', { ascending: false });

      if (!error && data) {
        setItems(data as MenuItem[]);
      }
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchRemotePromo = async () => {
    try {
      const { data } = await supabase
        .from('lounge_settings')
        .select('setting_value')
        .eq('setting_key', PROMO_SETTING_KEY)
        .maybeSingle();

      if (!data?.setting_value) {
        setPromo(null);
        localStorage.removeItem(PROMO_STORAGE_KEY);
        return;
      }

      const parsed = JSON.parse(String(data.setting_value)) as HappyHourPromo;
      if (parsed?.active && parsed.endsAt) {
        setPromo(parsed);
        localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(parsed));
      } else {
        setPromo(null);
        localStorage.removeItem(PROMO_STORAGE_KEY);
      }
    } catch {
      // Keep cached local promo if offline
    }
  };

  const formatPrice = (kesAmount: number) => {
    const { rate, symbol } = CURRENCY_RATES[currency];
    if (currency === 'KES') {
      return `KES ${Math.round(kesAmount).toLocaleString()}`;
    }
    const converted = (kesAmount * rate).toFixed(2);
    return `${symbol}${converted} (~KES ${Math.round(kesAmount).toLocaleString()})`;
  };

  const promoActiveNow = useMemo(
    () => Boolean(promo?.active && promoCountdown),
    [promo, promoCountdown]
  );

  const getEffectivePrice = (item: MenuItem) => {
    if (
      promoActiveNow &&
      promo &&
      (promo.category === 'All' || promo.category === item.category) &&
      promo.discountPercent > 0
    ) {
      return Math.max(1, Math.round(item.price * (1 - promo.discountPercent / 100)));
    }
    return item.price;
  };

  return {
    items,
    loading,
    promo,
    promoCountdown,
    promoActiveNow,
    formatPrice,
    getEffectivePrice,
  };
}