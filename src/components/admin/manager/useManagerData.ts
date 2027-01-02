import { useState, useEffect, useCallback } from 'react';
import { adminFetchTable, adminInsert, adminUpdate } from '../../../utils/adminApi';
import { ADMIN_AVATAR_STORAGE_KEY } from '../settings/types';
import { VIBE_PRESETS } from './navConfig';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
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

  const fetchLiveBadges = useCallback(async () => {
    try {
      const [ordersData, menuData] = await Promise.all([
        adminFetchTable<any>('orders', { select: 'id,status', limit: 500 }),
        adminFetchTable<any>('menu_items', { select: 'id,stock_quantity', limit: 500 }),
      ]);

      const waiting = ordersData.filter((o) =>
        String(o.status || '').toLowerCase().includes('awaiting')
      ).length;
      setPendingOrdersCount(waiting);

      const low = menuData.filter(
        (i) => Number(i.stock_quantity ?? 50) <= 10
      ).length;
      setLowStockCount(low);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const resvData = await adminFetchTable<any>('reservations', {
        select: '*',
        order: 'id.desc',
        limit: 1000,
      });
      setReservations(resvData);
    } catch {
      // Keep existing reservations if request fails
    }

    try {
      const vibeRows = await adminFetchTable<any>('lounge_status', {
        select: 'status_text',
        eq: 'id:1',
        limit: 1,
      });
      const statusText = vibeRows[0]?.status_text;
      if (statusText) {
        setCurrentVibe(statusText);
        if (setVibeStatus) setVibeStatus(statusText);
        localStorage.setItem(VIBE_STORAGE_KEY, statusText);
      }
    } catch {
      // Keep localStorage vibe if lounge_status is not in ADMIN_READABLE_TABLES yet
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/me`, { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        const avatar = json?.admin?.avatar_url;
        if (typeof avatar === 'string') {
          setAdminAvatar(avatar);
          if (avatar) localStorage.setItem(ADMIN_AVATAR_STORAGE_KEY, avatar);
        }
      }
    } catch {
      // Keep localStorage avatar if server is unreachable
    }

    await fetchLiveBadges();
    setLoading(false);
  }, [fetchLiveBadges, setVibeStatus]);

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
  }, [showManagerModal, fetchDashboardData, fetchLiveBadges]);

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