import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabaseClient';
import { AdminGuard } from './admin/AdminGuard';
import { ScannerTab } from './admin/ScannerTab';
import { AnalyticsTab } from './admin/AnalyticsTab';
import { WaiterDispatchTab } from './admin/WaiterDispatchTab';
import { AuditReconciliationTab } from './admin/AuditReconciliationTab';
import { MenuManagerTab } from './admin/MenuManagerTab';
import { InventoryUnitsTab } from './admin/InventoryUnitsTab';
import { LiveSettingsTab } from './admin/LiveSettingsTab';
import { KitchenBarDisplayTab } from './admin/KitchenBarDisplayTab';
import { KitchenInventoryTab } from './admin/KitchenInventoryTab';
import { CashierCounterTab } from './admin/CashierCounterTab';
import { EventsManagerTab } from './admin/EventsManagerTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import { ManagerOpsSuiteTab } from './admin/ManagerOpsSuiteTab';
import { LoungeProToolsTab } from './admin/LoungeProToolsTab';
import { BackOfficeSuiteTab } from './admin/BackOfficeSuiteTab';

interface ManagerModalProps {
  showManagerModal: boolean;
  setShowManagerModal: (show: boolean) => void;
  setVibeStatus?: (status: string) => void;
}

type AdminTab =
  | 'bar'
  | 'ops'
  | 'pro'
  | 'backoffice'
  | 'kitchen'
  | 'cashier'
  | 'scanner'
  | 'units'
  | 'menu'
  | 'events'
  | 'dispatch'
  | 'live'
  | 'audit'
  | 'analytics'
  | 'settings';

interface NavGroup {
  group: string;
  items: { id: AdminTab; icon: string; label: string }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Live Operations',
    items: [
      { id: 'bar', icon: '🍹', label: 'Bar Dispatch KDS' },
      { id: 'ops', icon: '⚡', label: 'Ops & Z-Report' },
      { id: 'kitchen', icon: '🍳', label: 'Kitchen & Waste' },
      { id: 'cashier', icon: '💵', label: 'Cashier / Counter' },
      { id: 'scanner', icon: '🚪', label: 'Entrance Scanner' },
    ],
  },
  {
    group: 'Venue & Catalog',
    items: [
      { id: 'menu', icon: '🍔', label: 'Menu & Stock' },
      { id: 'units', icon: '🏢', label: 'Tables & Rooms' },
      { id: 'events', icon: '🎉', label: 'Events Studio' },
      { id: 'live', icon: '🔴', label: 'Live Stream' },
      { id: 'pro', icon: '🚀', label: 'Pro Tools' },
    ],
  },
  {
    group: 'Team & System',
    items: [
      { id: 'dispatch', icon: '👔', label: 'Staff Roster' },
      { id: 'backoffice', icon: '🗂️', label: 'Back-Office' },
      { id: 'audit', icon: '📑', label: 'Shift Closing' },
      { id: 'analytics', icon: '📊', label: 'Peak Heatmap' },
      { id: 'settings', icon: '⚙️', label: 'Settings & 2FA' },
    ],
  },
];

const ALL_TABS = NAV_GROUPS.flatMap((g) => g.items);

const VIBE_PRESETS = [
  '🔥 Packed & Lit - Doors Open!',
  '🍹 Happy Hour Live Now!',
  '🎶 DJ On Deck - Come Through',
  '✨ Chill Lounge Mode',
  '🔒 Private Event Tonight',
];

export const ManagerModal: React.FC<ManagerModalProps> = ({
  showManagerModal,
  setShowManagerModal,
  setVibeStatus,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('bar');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const [reservations, setReservations] = useState<any[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [passSearch, setPassSearch] = useState('');
  const [searchResult, setSearchResult] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  const [currentVibe, setCurrentVibe] = useState(VIBE_PRESETS[0]);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!showManagerModal) return;
    fetchDashboardData();
    const interval = setInterval(fetchLiveBadges, 15000);
    return () => clearInterval(interval);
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
    await fetchLiveBadges();
    setLoading(false);
  };

  const handleVibeChange = async (newVibe: string) => {
    setCurrentVibe(newVibe);
    if (setVibeStatus) setVibeStatus(newVibe);
    try {
      await supabase
        .from('lounge_status')
        .upsert([{ id: 1, status_text: newVibe }], { onConflict: 'id' });
    } catch {
      // Keep UI state even if lounge_status schema differs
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
    await supabase.from('reservations').update({ status: nextStatus }).eq('id', id);
    fetchDashboardData();
    if (searchResult && searchResult.id === id) {
      setSearchResult({ ...searchResult, status: nextStatus });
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

  const handleSelectTab = (id: AdminTab) => {
    setActiveTab(id);
    setSidebarOpen(false);
  };

  // Swipe left on mobile drawer to close
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    if (deltaX < -60) setSidebarOpen(false);
    touchStartX.current = null;
  };

  const totalRevenue = reservations.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
  const currentTabInfo = ALL_TABS.find((t) => t.id === activeTab) || ALL_TABS[0];

  const getBadgeCount = (id: AdminTab): number => {
    if (id === 'bar') return pendingOrdersCount;
    if (id === 'ops') return lowStockCount;
    return 0;
  };

  if (!showManagerModal) return null;

  return (
    <div className="fixed inset-0 bg-zinc-950 z-50 flex flex-col overflow-hidden">
      <AdminGuard>
        <div className="flex flex-1 h-screen overflow-hidden relative">
          {/* Mobile Backdrop when Drawer is Open */}
          {sidebarOpen && (
            <div
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden"
            />
          )}

          {/* Sidebar / Slide-Out Drawer */}
          <aside
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className={`fixed lg:static inset-y-0 left-0 z-50 bg-zinc-950 border-r border-zinc-800/80 flex flex-col transition-all duration-300 ease-out ${
              sidebarOpen ? 'translate-x-0 w-72' : '-translate-x-full lg:translate-x-0'
            } ${desktopCollapsed ? 'lg:w-20' : 'lg:w-64'}`}
          >
            {/* Brand Header inside Sidebar */}
            <div className="h-16 px-4 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
              {!desktopCollapsed && (
                <div className="min-w-0">
                  <p className="font-serif font-black text-white text-sm tracking-wide truncate">
                    🛡️ RAPID ADMIN
                  </p>
                  <p className="text-[10px] text-amber-400 font-mono truncate">
                    Till 1815773 • HO 1346033
                  </p>
                </div>
              )}

              <button
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    setSidebarOpen(false);
                  } else {
                    setDesktopCollapsed(!desktopCollapsed);
                  }
                }}
                className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-xs shrink-0"
                title={desktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {desktopCollapsed ? '»' : '✕'}
              </button>
            </div>

            {/* Grouped Navigation Items */}
            <nav className="flex-1 overflow-y-auto p-3 space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.group} className="space-y-1">
                  {!desktopCollapsed && (
                    <p className="px-3 pb-1 text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-wider">
                      {group.group}
                    </p>
                  )}
                  {group.items.map((item) => {
                    const isActive = activeTab === item.id;
                    const badge = getBadgeCount(item.id);
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSelectTab(item.id)}
                        title={desktopCollapsed ? item.label : undefined}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                          isActive
                            ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                        } ${desktopCollapsed ? 'justify-center' : ''}`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="text-base leading-none">{item.icon}</span>
                          {!desktopCollapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!desktopCollapsed && badge > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                              isActive
                                ? 'bg-black text-amber-400'
                                : item.id === 'bar'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                : 'bg-red-500/20 text-red-400 border border-red-500/40'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            {/* Footer Exit Button */}
            <div className="p-3 border-t border-zinc-800/80 space-y-2 shrink-0">
              {!desktopCollapsed && (
                <button
                  onClick={handleCopyStaffPortalLink}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-[11px] font-bold bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 transition"
                >
                  <span>{copiedLink ? '✓ Copied Staff Link!' : '🔗 Copy Staff Portal Link'}</span>
                </button>
              )}

              <button
                onClick={() => {
                  setShowManagerModal(false);
                  window.location.hash = '';
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 border border-zinc-800 transition ${
                  desktopCollapsed ? 'justify-center' : ''
                }`}
              >
                <span>🚪</span>
                {!desktopCollapsed && <span>Exit Command Center</span>}
              </button>
            </div>
          </aside>

          {/* Main Spacious Content Area */}
          <div className="flex-1 flex flex-col min-w-0 bg-zinc-900/40 overflow-hidden">
            {/* Clean Top Bar with Quick Vibe & Refresh Controls */}
            <header className="h-16 px-4 sm:px-6 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden w-10 h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-white flex items-center justify-center text-base shrink-0"
                  aria-label="Open menu"
                >
                  ☰
                </button>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 truncate">
                    <span>{currentTabInfo.icon}</span>
                    <span className="truncate">{currentTabInfo.label}</span>
                  </h2>
                  <p className="text-[10px] text-zinc-500 font-mono hidden sm:block">
                    Rapid Lounge Voi • Manager Command Center
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Quick Live Vibe Selector */}
                <select
                  value={currentVibe}
                  onChange={(e) => handleVibeChange(e.target.value)}
                  title="Update live vibe shown on Navbar"
                  className="hidden md:block bg-zinc-900 border border-amber-500/30 rounded-xl px-3 py-2 text-[11px] font-bold text-amber-400 focus:outline-none focus:border-amber-500 cursor-pointer max-w-[200px]"
                >
                  {VIBE_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>

                {/* Quick Refresh Button */}
                <button
                  onClick={fetchDashboardData}
                  title="Refresh live counts & reservations"
                  className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-amber-400 flex items-center justify-center text-xs shrink-0 transition"
                >
                  🔄
                </button>

                <button
                  onClick={() => {
                    setShowManagerModal(false);
                    window.location.hash = '';
                  }}
                  className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-xs shrink-0 transition"
                  title="Close Portal"
                >
                  ✕
                </button>
              </div>
            </header>

            {/* Active Workspace View */}
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="max-w-6xl mx-auto">
                {activeTab === 'bar' && <KitchenBarDisplayTab />}
                {activeTab === 'ops' && <ManagerOpsSuiteTab />}
                {activeTab === 'pro' && <LoungeProToolsTab />}
                {activeTab === 'backoffice' && <BackOfficeSuiteTab />}
                {activeTab === 'kitchen' && <KitchenInventoryTab />}
                {activeTab === 'cashier' && <CashierCounterTab />}
                {activeTab === 'scanner' && (
                  <ScannerTab
                    reservations={reservations}
                    passSearch={passSearch}
                    setPassSearch={setPassSearch}
                    searchResult={searchResult}
                    onSearch={handleSearch}
                    onCheckIn={handleCheckIn}
                    onExportCSV={handleExportCSV}
                    totalRevenue={totalRevenue}
                    loading={loading}
                  />
                )}
                {activeTab === 'units' && <InventoryUnitsTab />}
                {activeTab === 'menu' && <MenuManagerTab />}
                {activeTab === 'events' && <EventsManagerTab />}
                {activeTab === 'dispatch' && <WaiterDispatchTab />}
                {activeTab === 'live' && <LiveSettingsTab />}
                {activeTab === 'audit' && <AuditReconciliationTab />}
                {activeTab === 'analytics' && <AnalyticsTab />}
                {activeTab === 'settings' && (
                  <AdminSettingsTab
                    userProfile={{ username: 'admin', email: 'manager@rapidlounge.co.ke' }}
                    onProfileUpdate={fetchDashboardData}
                  />
                )}
              </div>
            </main>
          </div>
        </div>
      </AdminGuard>
    </div>
  );
};