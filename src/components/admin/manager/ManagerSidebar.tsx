import React, { useRef } from 'react';
import { NAV_GROUPS, type AdminTab } from './navConfig';

interface ManagerSidebarProps {
  activeTab: AdminTab;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  desktopCollapsed: boolean;
  setDesktopCollapsed: (collapsed: boolean) => void;
  adminAvatar: string;
  pendingOrdersCount: number;
  lowStockCount: number;
  copiedLink: boolean;
  onSelectTab: (id: AdminTab) => void;
  onCopyStaffLink: () => void;
  onExit: () => void;
}

export const ManagerSidebar: React.FC<ManagerSidebarProps> = ({
  activeTab,
  sidebarOpen,
  setSidebarOpen,
  desktopCollapsed,
  setDesktopCollapsed,
  adminAvatar,
  pendingOrdersCount,
  lowStockCount,
  copiedLink,
  onSelectTab,
  onCopyStaffLink,
  onExit,
}) => {
  const touchStartX = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    if (deltaX < -60) setSidebarOpen(false);
    touchStartX.current = null;
  };

  const getBadgeCount = (id: AdminTab): number => {
    if (id === 'bar') return pendingOrdersCount;
    if (id === 'ops') return lowStockCount;
    return 0;
  };

  return (
    <>
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden"
        />
      )}

      <aside
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-50 h-[100dvh] max-h-[100dvh] overflow-hidden bg-zinc-950 border-r border-zinc-800/80 flex flex-col shrink-0 transition-all duration-300 ease-out ${
          sidebarOpen
            ? 'translate-x-0 w-64 max-w-[82vw]'
            : '-translate-x-full lg:translate-x-0'
        } ${desktopCollapsed ? 'lg:w-20' : 'lg:w-64'}`}
      >
        <div className="h-14 px-3 border-b border-zinc-800/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              title="Edit Manager Profile Photo"
              className="w-8 h-8 rounded-full border border-amber-500/70 bg-zinc-900 overflow-hidden flex items-center justify-center shrink-0 hover:ring-2 hover:ring-amber-500/40 transition"
            >
              {adminAvatar ? (
                <img src={adminAvatar} alt="Admin" className="w-full h-full object-cover" />
              ) : (
                <span className="text-sm leading-none">🛡️</span>
              )}
            </button>

            {!desktopCollapsed && (
              <div className="min-w-0">
                <p className="font-serif font-black text-white text-xs sm:text-sm tracking-wide truncate">
                  RAPID ADMIN
                </p>
                <p className="text-[9px] text-amber-400 font-mono truncate">
                  Till 1815773 • HO 1346033
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) {
                setSidebarOpen(false);
              } else {
                setDesktopCollapsed(!desktopCollapsed);
              }
            }}
            className="w-7 h-7 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-xs shrink-0"
            title={desktopCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {desktopCollapsed ? '»' : '✕'}
          </button>
        </div>

        {/* Raised Action Bar — Always visible right below header on laptop & mobile */}
        <div className="p-2 border-b border-zinc-800/80 bg-zinc-950 shrink-0">
          {desktopCollapsed ? (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={onCopyStaffLink}
                title="Copy Staff Portal Link"
                className="w-full flex items-center justify-center py-1.5 rounded-lg text-xs font-bold bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 transition"
              >
                {copiedLink ? '✓' : '🔗'}
              </button>
              <button
                type="button"
                onClick={onExit}
                title="Exit Command Center"
                className="w-full flex items-center justify-center py-1.5 rounded-lg text-xs font-bold bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 border border-zinc-800 transition"
              >
                🚪
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onCopyStaffLink}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 transition truncate"
              >
                <span className="truncate">{copiedLink ? '✓ Copied!' : '🔗 Staff Link'}</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold bg-zinc-900 hover:bg-red-500/20 text-zinc-300 hover:text-red-400 border border-zinc-800 transition truncate"
              >
                <span>🚪</span>
                <span className="truncate">Exit Admin</span>
              </button>
            </div>
          )}
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2.5">
          {NAV_GROUPS.map((group) => (
            <div key={group.group} className="space-y-0.5">
              {!desktopCollapsed && (
                <p className="px-2.5 pb-0.5 text-[9px] font-mono font-bold text-zinc-500 uppercase tracking-wider">
                  {group.group}
                </p>
              )}
              {group.items.map((item) => {
                const isActive = activeTab === item.id;
                const badge = getBadgeCount(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    title={desktopCollapsed ? item.label : undefined}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                      isActive
                        ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                    } ${desktopCollapsed ? 'justify-center' : ''}`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="text-sm leading-none">{item.icon}</span>
                      {!desktopCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!desktopCollapsed && badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono font-black ${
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
      </aside>
    </>
  );
};