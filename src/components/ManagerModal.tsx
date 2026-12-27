import React, { useState, lazy, Suspense } from 'react';
import { AdminGuard } from './admin/AdminGuard';
import { ALL_TABS, type AdminTab } from './admin/manager/navConfig';
import { useManagerData } from './admin/manager/useManagerData';
import { ManagerSidebar } from './admin/manager/ManagerSidebar';
import { ManagerHeader } from './admin/manager/ManagerHeader';

const ScannerTab = lazy(() =>
  import('./admin/ScannerTab').then((m) => ({ default: m.ScannerTab }))
);
const AnalyticsTab = lazy(() =>
  import('./admin/AnalyticsTab').then((m) => ({ default: m.AnalyticsTab }))
);
const WaiterDispatchTab = lazy(() =>
  import('./admin/WaiterDispatchTab').then((m) => ({ default: m.WaiterDispatchTab }))
);
const StaffIssuesTab = lazy(() =>
  import('./admin/StaffIssuesTab').then((m) => ({ default: m.StaffIssuesTab }))
);
const AuditReconciliationTab = lazy(() =>
  import('./admin/AuditReconciliationTab').then((m) => ({ default: m.AuditReconciliationTab }))
);
const MenuManagerTab = lazy(() =>
  import('./admin/MenuManagerTab').then((m) => ({ default: m.MenuManagerTab }))
);
const InventoryUnitsTab = lazy(() =>
  import('./admin/InventoryUnitsTab').then((m) => ({ default: m.InventoryUnitsTab }))
);
const LiveSettingsTab = lazy(() =>
  import('./admin/LiveSettingsTab').then((m) => ({ default: m.LiveSettingsTab }))
);
const KitchenBarDisplayTab = lazy(() =>
  import('./admin/KitchenBarDisplayTab').then((m) => ({ default: m.KitchenBarDisplayTab }))
);
const KitchenInventoryTab = lazy(() =>
  import('./admin/KitchenInventoryTab').then((m) => ({ default: m.KitchenInventoryTab }))
);
const CashierCounterTab = lazy(() =>
  import('./admin/CashierCounterTab').then((m) => ({ default: m.CashierCounterTab }))
);
const EventsManagerTab = lazy(() =>
  import('./admin/EventsManagerTab').then((m) => ({ default: m.EventsManagerTab }))
);
const AdminSettingsTab = lazy(() =>
  import('./admin/AdminSettingsTab').then((m) => ({ default: m.AdminSettingsTab }))
);
const ManagerOpsSuiteTab = lazy(() =>
  import('./admin/ManagerOpsSuiteTab').then((m) => ({ default: m.ManagerOpsSuiteTab }))
);
const LoungeProToolsTab = lazy(() =>
  import('./admin/LoungeProToolsTab').then((m) => ({ default: m.LoungeProToolsTab }))
);
const BackOfficeSuiteTab = lazy(() =>
  import('./admin/BackOfficeSuiteTab').then((m) => ({ default: m.BackOfficeSuiteTab }))
);
const AiFeedbackTab = lazy(() =>
  import('./admin/AiFeedbackTab').then((m) => ({ default: m.AiFeedbackTab }))
);
const OpenTabsAdminTab = lazy(() =>
  import('./admin/OpenTabsAdminTab').then((m) => ({ default: m.OpenTabsAdminTab }))
);

interface ManagerModalProps {
  showManagerModal: boolean;
  setShowManagerModal: (show: boolean) => void;
  setVibeStatus?: (status: string) => void;
}

const TabLoadingFallback = () => (
  <div className="p-8 text-center text-xs font-mono text-zinc-400">
    Loading module...
  </div>
);

export const ManagerModal: React.FC<ManagerModalProps> = ({
  showManagerModal,
  setShowManagerModal,
  setVibeStatus,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('bar');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  const data = useManagerData(showManagerModal, setVibeStatus);
  const currentTabInfo = ALL_TABS.find((t) => t.id === activeTab) || ALL_TABS[0];

  const handleSelectTab = (id: AdminTab) => {
    setActiveTab(id);
    setSidebarOpen(false);
  };

  const handleExit = () => {
    setShowManagerModal(false);
    window.location.hash = '';
  };

  if (!showManagerModal) return null;

  return (
    <div className="fixed inset-0 bg-zinc-950 z-50 flex flex-col overflow-hidden">
      <AdminGuard>
        <div className="flex flex-1 h-[100dvh] overflow-hidden relative">
          <ManagerSidebar
            activeTab={activeTab}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
            desktopCollapsed={desktopCollapsed}
            setDesktopCollapsed={setDesktopCollapsed}
            adminAvatar={data.adminAvatar}
            pendingOrdersCount={data.pendingOrdersCount}
            lowStockCount={data.lowStockCount}
            copiedLink={data.copiedLink}
            onSelectTab={handleSelectTab}
            onCopyStaffLink={data.handleCopyStaffPortalLink}
            onExit={handleExit}
          />

          <div className="flex-1 flex flex-col min-w-0 bg-zinc-900/40 overflow-hidden">
            <ManagerHeader
              currentTabInfo={currentTabInfo}
              currentVibe={data.currentVibe}
              onOpenSidebar={() => setSidebarOpen(true)}
              onVibeChange={data.handleVibeChange}
              onRefresh={data.fetchDashboardData}
              onExit={handleExit}
            />

            <main className="flex-1 overflow-y-auto p-2 sm:p-5 lg:p-8 pb-6 sm:pb-8">
              <div className="max-w-6xl mx-auto">
                <Suspense fallback={<TabLoadingFallback />}>
                  {activeTab === 'bar' && <KitchenBarDisplayTab />}
                  {activeTab === 'tabs' && <OpenTabsAdminTab />}
                  {activeTab === 'ops' && <ManagerOpsSuiteTab />}
                  {activeTab === 'pro' && <LoungeProToolsTab />}
                  {activeTab === 'backoffice' && <BackOfficeSuiteTab />}
                  {activeTab === 'kitchen' && <KitchenInventoryTab />}
                  {activeTab === 'cashier' && <CashierCounterTab />}
                  {activeTab === 'scanner' && (
                    <ScannerTab
                      reservations={data.reservations}
                      passSearch={data.passSearch}
                      setPassSearch={data.setPassSearch}
                      searchResult={data.searchResult}
                      onSearch={data.handleSearch}
                      onCheckIn={data.handleCheckIn}
                      onExportCSV={data.handleExportCSV}
                      totalRevenue={data.totalRevenue}
                      loading={data.loading}
                    />
                  )}
                  {activeTab === 'units' && <InventoryUnitsTab />}
                  {activeTab === 'menu' && <MenuManagerTab />}
                  {activeTab === 'events' && <EventsManagerTab />}
                  {activeTab === 'dispatch' && <WaiterDispatchTab />}
                  {activeTab === 'issues' && <StaffIssuesTab />}
                  {activeTab === 'live' && <LiveSettingsTab />}
                  {activeTab === 'audit' && <AuditReconciliationTab />}
                  {activeTab === 'analytics' && <AnalyticsTab />}
                  {activeTab === 'feedback' && <AiFeedbackTab />}
                  {activeTab === 'settings' && (
                    <AdminSettingsTab
                      userProfile={{
                        username: 'admin',
                        email: 'manager@rapidlounge.co.ke',
                        avatar_url: data.adminAvatar,
                      }}
                      onProfileUpdate={data.fetchDashboardData}
                    />
                  )}
                </Suspense>
              </div>
            </main>
          </div>
        </div>
      </AdminGuard>
    </div>
  );
};