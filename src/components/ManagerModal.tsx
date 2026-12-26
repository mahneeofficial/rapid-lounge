import React, { useState } from 'react';
import { AdminGuard } from './admin/AdminGuard';
import { ScannerTab } from './admin/ScannerTab';
import { AnalyticsTab } from './admin/AnalyticsTab';
import { WaiterDispatchTab } from './admin/WaiterDispatchTab';
import { StaffIssuesTab } from './admin/StaffIssuesTab';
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
import { AiFeedbackTab } from './admin/AiFeedbackTab';
import { OpenTabsAdminTab } from './admin/OpenTabsAdminTab';
import { ALL_TABS, type AdminTab } from './admin/manager/navConfig';
import { useManagerData } from './admin/manager/useManagerData';
import { ManagerSidebar } from './admin/manager/ManagerSidebar';
import { ManagerHeader } from './admin/manager/ManagerHeader';

interface ManagerModalProps {
  showManagerModal: boolean;
  setShowManagerModal: (show: boolean) => void;
  setVibeStatus?: (status: string) => void;
}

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
              </div>
            </main>
          </div>
        </div>
      </AdminGuard>
    </div>
  );
};