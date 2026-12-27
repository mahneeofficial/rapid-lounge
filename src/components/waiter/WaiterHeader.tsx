import React from 'react';
import {
  SOUND_PRESETS,
  type SoundPresetId,
} from '../../utils/notificationSounds';
import { NotificationBell } from '../notifications/NotificationBell';
import type { NotificationRole } from '../notifications/notificationCatalog';

interface WaiterHeaderProps {
  icon: string;
  title: string;
  subtitle: string;
  username?: string;
  badge?: string;
  role?: Exclude<NotificationRole, 'customer' | 'admin'>;
  soundEnabled: boolean;
  soundPreset: SoundPresetId;
  notifPermission: NotificationPermission | 'unsupported';
  onToggleSound: () => void;
  onChangeSoundPreset: (preset: SoundPresetId) => void;
  onEnableAlerts: () => void;
  onLogout: () => void;
  onClose: () => void;
}

export const WaiterHeader: React.FC<WaiterHeaderProps> = ({
  icon,
  title,
  subtitle,
  username,
  badge,
  role = 'waiter',
  soundEnabled,
  soundPreset,
  notifPermission,
  onToggleSound,
  onChangeSoundPreset,
  onEnableAlerts,
  onLogout,
  onClose,
}) => {
  const isLoggedIn = Boolean(username);

  return (
    <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 max-w-5xl mx-auto w-full">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-amber-500 text-black font-black rounded-xl flex items-center justify-center text-lg shrink-0">
          {icon}
        </div>
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            {title}
          </h3>
          <p className="text-[10px] text-zinc-400">
            {subtitle} • Isolated Staff Terminal
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isLoggedIn && (
          <>
            <NotificationBell role={role} title={`${role.toUpperCase()} Alerts`} />

            <select
              value={soundPreset}
              onChange={(e) => onChangeSoundPreset(e.target.value as SoundPresetId)}
              className="bg-zinc-950 border border-zinc-700 text-zinc-200 text-[10px] font-bold rounded-full px-2.5 py-1 focus:outline-none focus:border-amber-500"
              title="Choose notification sound"
            >
              {SOUND_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  🎵 {p.label} ({p.duration})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onToggleSound}
              className={`text-[10px] px-2.5 py-1 rounded-full font-mono font-bold border transition ${
                soundEnabled
                  ? 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700'
              }`}
              title="Toggle custom order sound"
            >
              {soundEnabled ? '🔊 Sound ON' : '🔇 Muted'}
            </button>
          </>
        )}

        {isLoggedIn && notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
          <button
            type="button"
            onClick={onEnableAlerts}
            className="text-[11px] bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/40 px-3 py-1.5 rounded-xl font-bold transition"
          >
            🔔 Enable Order Alerts
          </button>
        )}

        {isLoggedIn && notifPermission === 'granted' && (
          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-full font-mono font-bold">
            🔔 Alerts ON
          </span>
        )}

        {isLoggedIn ? (
          <>
            <span className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/30 px-3 py-1 rounded-full font-bold">
              {username} ({badge})
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1.5 rounded-xl font-bold"
            >
              Logout
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1.5 rounded-xl"
          >
            Close
          </button>
        )}
      </div>
    </div>
  );
};