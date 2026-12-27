import { useState, useEffect } from 'react';
import { supabase } from '../../../supabaseClient';
import { adminInsert, adminUpdate } from '../../../utils/adminApi';
import { ADMIN_AVATAR_STORAGE_KEY } from '../settings/types';
import { VIBE_PRESETS } from './navConfig';

const VIBE_STORAGE_KEY = 'rl_vibe_status';

export function useManagerData(
  showManagerModal: boolean,
  setVibeStatus?: (status: string) => void
) {
  const [adminAvatar, setAdminAvatar] = useState<string>(() => {
    try {
      return localStorage.getItem(ADMIN_AVATAR_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [reservations, setReservations] = useState<any[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [passSearch, setPassSearch] = useState('');
  const [searchResult, setSearchResult] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  const [currentVibe, setCurrentVibe] = useState<string>(() => {
    try {
      return localStorage.getItem(VIBE_STORAGE_KEY) || VIBE_PRESETS[0];
    } catch {
      return VIBE_PRESETS[0];
    }
  });
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const handleAvatarChange = (e: Event) => {
      const custom = e as CustomEvent<string>;
      setAdminAvatar(custom.detail || '');
    };
    window.addEventListener('rl-admin-avatar-change', handleAvatarChange);
    return () => window.removeEventListener('rl-admin-avatar-change', handleAvatarChange);
  }, []);

  useEffect(() => {
    if (!showManagerModal) return;
    fetchDashboardData();
    const interval = setInterval(() => {
      if (!document.hidden) fetchLiveBadges();
    }, 15000);
    const onVisibility = () => {
      if (!document.hidden) fetchLiveBadges();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [showManagerModal]);

  const fetchLiveBadges = async () => {
    try {
      const [ordersRes, menuRes] = await Promise.all([
        supabase.from('orders').select('id, status'),
        supabase.from('menu_items').select('id, stock_quantity'),
      ]);

      if (ordersRes.data) {
        const waiting = ordersRes.data.filter((o) =>
          String(o.status || '').toLowerCase().includes('awaiting')
        ).length;
        setPendingOrdersCount(waiting);
      }

      if (menuRes.data) {
        const low = menuRes.data.filter(
          (i) => Number(i.stock_quantity ?? 50) <= 10
        ).length;
        setLowStockCount(low);
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('reservations')
      .select('*')
      .order('id', { ascending: false });
    if (data) setReservations(data);

    try {
      const { data: vibeRow } = await supabase
        .from('lounge_status')
        .select('status_text')
        .eq('id', 1)
        .maybeSingle();
      if (vibeRow?.status_text) {
        setCurrentVibe(vibeRow.status_text);
        if (setVibeStatus) setVibeStatus(vibeRow.status_text);
        localStorage.setItem(VIBE_STORAGE_KEY, vibeRow.status_text);
      }
    } catch {
      // Ignore if lounge_status is blocked by RLS
    }

    try {
      const { data: adminRow } = await supabase
        .from('admin_users')
        .select('avatar_url')
        .eq('username', 'admin')
        .maybeSingle();
      if (adminRow && typeof adminRow.avatar_url === 'string') {
        setAdminAvatar(adminRow.avatar_url);
        if (adminRow.avatar_url) {
          localStorage.setItem(ADMIN_AVATAR_STORAGE_KEY, adminRow.avatar_url);
        }
      }
    } catch {
      // Keep localStorage avatar if Supabase row is unavailable
    }

    await fetchLiveBadges();
    setLoading(false);
  };

  const handleVibeChange = async (newVibe: string) => {
    setCurrentVibe(newVibe);
    if (setVibeStatus) setVibeStatus(newVibe);
    try {
      localStorage.setItem(VIBE_STORAGE_KEY, newVibe);
      window.dispatchEvent(new CustomEvent('rl-vibe-status-change', { detail: newVibe }));
    } catch {
      // Ignore storage errors
    }
    try {
      const updated = await adminUpdate('lounge_status', 1, { status_text: newVibe });
      if (!Array.isArray(updated) || updated.length === 0) {
        await adminInsert('lounge_status', { id: 1, status_text: newVibe });
      }
    } catch {
      try {
        await adminInsert('lounge_status', { id: 1, status_text: newVibe });
      } catch {
        // Keep UI state if lounge_status schema differs
      }
    }
  };

  const handleCopyStaffPortalLink = async () => {
    const staffUrl = `${window.location.origin}/#rl-floor-ops-v901`;
    try {
      await navigator.clipboard.writeText(staffUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passSearch.trim()) return;
    const query = passSearch.trim().toLowerCase();
    const match = reservations.find(
      (r) =>
        String(r.ticket_code || '').toLowerCase().includes(query) ||
        String(r.phone || '').includes(query) ||
        String(r.customer_name || '').toLowerCase().includes(query)
    );
    setSearchResult(match || null);
  };

  const handleCheckIn = async (id: number, currentStatus: string) => {
    const nextStatus = currentStatus === 'Checked-In' ? 'Confirmed' : 'Checked-In';
    try {
      await adminUpdate('reservations', id, { status: nextStatus });
      fetchDashboardData();
      if (searchResult && searchResult.id === id) {
        setSearchResult({ ...searchResult, status: nextStatus });
      }
    } catch {
      // Ignore or refresh state
      fetchDashboardData();
    }
  };

  const handleExportCSV = () => {
    if (reservations.length === 0) return;
    const headers = [
      'Pass Code',
      'Customer Name',
      'Phone',
      'Unit',
      'Date',
      'Time',
      'Amount (KES)',
      'Status',
    ];
    const rows = reservations.map((r) => [
      r.ticket_code,
      `"${r.customer_name}"`,
      r.phone,
      `"${r.unit_booked}"`,
      r.date,
      r.time,
      r.total_amount,
      r.status || 'Confirmed',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute(
      'download',
      `Rapid_Lounge_Reservations_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalRevenue = reservations.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);

  return {
    adminAvatar,
    reservations,
    pendingOrdersCount,
    lowStockCount,
    passSearch,
    setPassSearch,
    searchResult,
    loading,
    currentVibe,
    copiedLink,
    totalRevenue,
    fetchDashboardData,
    handleVibeChange,
    handleCopyStaffPortalLink,
    handleSearch,
    handleCheckIn,
    handleExportCSV,
  };
}