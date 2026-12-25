import { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { CURRENCY_RATES, type AppCurrency } from './types';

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

  useEffect(() => {
    fetchInventory();

    const handleCurrencyChange = (e: Event) => {
      const custom = e as CustomEvent<AppCurrency>;
      if (custom.detail) setCurrency(custom.detail);
    };
    window.addEventListener('rl-currency-change', handleCurrencyChange);
    return () => window.removeEventListener('rl-currency-change', handleCurrencyChange);
  }, [bookingDate]);

  const fetchInventory = async () => {
    setLoading(true);
    const activeDate =
      bookingDate && /^\d{4}-\d{2}-\d{2}$/.test(bookingDate) ? bookingDate : todayStr;

    const { data: unitData } = await supabase
      .from('inventory_units')
      .select('*')
      .order('id', { ascending: true });

    const { data: resData } = await supabase
      .from('reservations')
      .select('*')
      .eq('date', activeDate);

    if (unitData) {
      const computedUnits = unitData.map((unit) => {
        const bookedForUnit = resData
          ? resData
              .filter((r) => (r.unit_booked || '').includes(unit.name) && r.status !== 'Cancelled')
              .reduce(
                (sum, r) =>
                  sum + (r.guests ? parseInt(r.guests, 10) || unit.total_seats : unit.total_seats),
                0
              )
          : 0;

        const remaining = Math.max(0, unit.total_seats - bookedForUnit);
        return { ...unit, remaining_seats: remaining, is_full: remaining <= 0 };
      });
      setUnits(computedUnits);
    } else {
      setUnits([]);
    }
    setLoading(false);
  };

  const formatPrice = (kesAmount: number) => {
    const { rate, symbol } = CURRENCY_RATES[currency];
    if (currency === 'KES') {
      return `KES ${Math.round(kesAmount).toLocaleString()}`;
    }
    return `${symbol}${(kesAmount * rate).toFixed(2)} (~KES ${Math.round(kesAmount).toLocaleString()})`;
  };

  return { units, loading, fetchInventory, formatPrice };
}