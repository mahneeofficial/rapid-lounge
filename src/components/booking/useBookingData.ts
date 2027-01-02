import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../supabaseClient';
import { CURRENCY_RATES, type AppCurrency } from './types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

interface AvailabilityRow {
  unit_booked?: string;
  guests?: string;
  status?: string;
}

export function useBookingData(bookingDate: string, todayStr: string) {
  const [units, setUnits] = useState<any[]>([]);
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

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    const activeDate =
      bookingDate && /^\d{4}-\d{2}-\d{2}$/.test(bookingDate) ? bookingDate : todayStr;

    const { data: unitData } = await supabase
      .from('inventory_units')
      .select('*')
      .order('id', { ascending: true });

    let resData: AvailabilityRow[] = [];
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/reservations/availability?date=${encodeURIComponent(activeDate)}`
      );
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (Array.isArray(json?.data)) resData = json.data;
      }
    } catch {
      resData = [];
    }

    if (unitData) {
      const computedUnits = unitData.map((unit) => {
        const bookedForUnit = resData
          .filter((r) => (r.unit_booked || '').includes(unit.name) && r.status !== 'Cancelled')
          .reduce(
            (sum, r) =>
              sum + (r.guests ? parseInt(r.guests, 10) || unit.total_seats : unit.total_seats),
            0
          );

        const remaining = Math.max(0, unit.total_seats - bookedForUnit);
        return { ...unit, remaining_seats: remaining, is_full: remaining <= 0 };
      });
      setUnits(computedUnits);
    } else {
      setUnits([]);
    }
    setLoading(false);
  }, [bookingDate, todayStr]);

  useEffect(() => {
    fetchInventory();

    const handleCurrencyChange = (e: Event) => {
      const custom = e as CustomEvent<AppCurrency>;
      if (custom.detail) setCurrency(custom.detail);
    };
    window.addEventListener('rl-currency-change', handleCurrencyChange);
    return () => window.removeEventListener('rl-currency-change', handleCurrencyChange);
  }, [fetchInventory]);

  const formatPrice = (kesAmount: number) => {
    const { rate, symbol } = CURRENCY_RATES[currency];
    if (currency === 'KES') {
      return `KES ${Math.round(kesAmount).toLocaleString()}`;
    }
    return `${symbol}${(kesAmount * rate).toFixed(2)} (~KES ${Math.round(kesAmount).toLocaleString()})`;
  };

  return { units, loading, fetchInventory, formatPrice };
}