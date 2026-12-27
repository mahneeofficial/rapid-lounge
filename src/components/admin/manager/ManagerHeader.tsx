import React from 'react';
import { VIBE_PRESETS, type NavItem } from './navConfig';
import { NotificationBell } from '../../notifications/NotificationBell';

interface ManagerHeaderProps {
  currentTabInfo: NavItem;
  currentVibe: string;
  onOpenSidebar: () => void;
  onVibeChange: (newVibe: string) => void;
  onRefresh: () => void;
  onExit: () => void;
}

export const ManagerHeader: React.FC<ManagerHeaderProps> = ({
  currentTabInfo,
  currentVibe,
  onOpenSidebar,
  onVibeChange,
  onRefresh,
  onExit,
}) => {
  return (
    <header className="h-12 sm:h-16 px-2.5 sm:px-6 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-3 shrink-0">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onOpenSidebar}
          className="lg:hidden w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-white flex items-center justify-center text-sm shrink-0"
          aria-label="Open menu"
        >
          ☰
        </button>
        <div className="min-w-0">
          <h2 className="text-xs sm:text-base font-bold text-white flex items-center gap-1.5 sm:gap-2 truncate">
            <span>{currentTabInfo.icon}</span>
            <span className="truncate">{currentTabInfo.label}</span>
          </h2>
          <p className="text-[10px] text-zinc-500 font-mono hidden sm:block">
            Rapid Lounge Voi • Manager Command Center
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <select
          value={currentVibe}
          onChange={(e) => onVibeChange(e.target.value)}
          title="Update live vibe shown on Navbar"
          className="hidden md:block bg-zinc-900 border border-amber-500/30 rounded-xl px-3 py-2 text-[11px] font-bold text-amber-400 focus:outline-none focus:border-amber-500 cursor-pointer max-w-[200px]"
        >
          {VIBE_PRESETS.map((preset) => (
            <option key={preset} value={preset}>
              {preset}
            </option>
          ))}
        </select>

        <NotificationBell role="admin" title="Manager Alerts" />

        <button
          onClick={onRefresh}
          title="Refresh live counts & reservations"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-amber-400 flex items-center justify-center text-xs shrink-0 transition"
        >
          🔄
        </button>

        <button
          onClick={onExit}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-xs shrink-0 transition"
          title="Close Portal"
        >
          ✕
        </button>
      </div>
    </header>
  );
};