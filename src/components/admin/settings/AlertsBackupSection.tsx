import React, { useState } from 'react';
import {
  SOUND_PRESETS,
  getSavedSoundPreset,
  saveSoundPreset,
  playNotificationSound,
  type SoundPresetId,
} from '../../../utils/notificationSounds';

interface AlertsSectionProps {
  lowStockThreshold: string;
  soundNewOrder: boolean;
  setSoundNewOrder: (val: boolean) => void;
  soundCashAlert: boolean;
  setSoundCashAlert: (val: boolean) => void;
  lowStockAlert: boolean;
  setLowStockAlert: (val: boolean) => void;
  whatsappSummary: boolean;
  setWhatsappSummary: (val: boolean) => void;
}

export const AlertsSection: React.FC<AlertsSectionProps> = ({
  lowStockThreshold,
  soundNewOrder,
  setSoundNewOrder,
  soundCashAlert,
  setSoundCashAlert,
  lowStockAlert,
  setLowStockAlert,
  whatsappSummary,
  setWhatsappSummary,
}) => {
  const [soundPreset, setSoundPreset] = useState<SoundPresetId>(getSavedSoundPreset);

  const handleSelectSound = (preset: SoundPresetId) => {
    setSoundPreset(preset);
    saveSoundPreset(preset);
    playNotificationSound(preset);
  };

  const items = [
    {
      title: 'New Order Alert',
      desc: 'Chime when a paid order hits the bartender screen.',
      checked: soundNewOrder,
      toggle: () => setSoundNewOrder(!soundNewOrder),
    },
    {
      title: 'Cash Collection Warning',
      desc: 'Red alert when a customer picks Cash on Delivery.',
      checked: soundCashAlert,
      toggle: () => setSoundCashAlert(!soundCashAlert),
    },
    {
      title: 'Low-Stock Kitchen & Bar Alert',
      desc: `Flag items below ${lowStockThreshold} units.`,
      checked: lowStockAlert,
      toggle: () => setLowStockAlert(!lowStockAlert),
    },
    {
      title: 'Daily WhatsApp Shift Summary',
      desc: 'Prepare closing sales summary for WhatsApp.',
      checked: whatsappSummary,
      toggle: () => setWhatsappSummary(!whatsappSummary),
    },
  ];

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-2 sm:space-y-3">
      <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
        Dispatch Alerts &amp; Notifications
      </h4>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 sm:p-4 bg-zinc-900 border border-amber-500/30 rounded-lg sm:rounded-xl">
        <div className="min-w-0">
          <h5 className="text-[11px] sm:text-xs font-bold text-white leading-tight">
            Admin Alert Sound Tone
          </h5>
          <p className="text-[10px] text-zinc-400 leading-snug mt-0.5">
            Choose and preview the notification sound used on this device.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={soundPreset}
            onChange={(e) => handleSelectSound(e.target.value as SoundPresetId)}
            className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white focus:outline-none focus:border-amber-500"
          >
            {SOUND_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                🎵 {p.label} ({p.duration})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => playNotificationSound(soundPreset)}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-black text-[10px] font-bold transition"
          >
            Test
          </button>
        </div>
      </div>

      {items.map((item) => (
        <div
          key={item.title}
          className="flex items-center justify-between gap-2.5 p-2.5 sm:p-4 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl"
        >
          <div className="min-w-0">
            <h5 className="text-[11px] sm:text-xs font-bold text-white leading-tight">
              {item.title}
            </h5>
            <p className="text-[10px] text-zinc-400 leading-snug mt-0.5">{item.desc}</p>
          </div>
          <input
            type="checkbox"
            checked={item.checked}
            onChange={item.toggle}
            className="w-4 h-4 sm:w-5 sm:h-5 accent-amber-500 cursor-pointer shrink-0"
          />
        </div>
      ))}
    </div>
  );
};

interface BackupSectionProps {
  totpEnabled: boolean;
  onExportBackup: () => void;
  onResetPreferences: () => void;
}

export const BackupSection: React.FC<BackupSectionProps> = ({
  totpEnabled,
  onExportBackup,
  onResetPreferences,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-3 sm:space-y-4">
      <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
        Backup &amp; System Diagnostics
      </h4>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 text-[11px] sm:text-xs">
        <div className="bg-zinc-900 border border-zinc-800 p-2.5 sm:p-4 rounded-lg sm:rounded-xl space-y-0.5 sm:space-y-1">
          <p className="text-zinc-500 font-mono text-[9px] sm:text-[10px]">PLATFORM</p>
          <p className="text-emerald-400 font-bold leading-tight">SaaS Ready</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 p-2.5 sm:p-4 rounded-lg sm:rounded-xl space-y-0.5 sm:space-y-1">
          <p className="text-zinc-500 font-mono text-[9px] sm:text-[10px]">2FA STATUS</p>
          <p
            className={`font-bold leading-tight ${
              totpEnabled ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {totpEnabled ? 'Verified' : 'Not Enabled'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onExportBackup}
          className="flex-1 sm:flex-none bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 font-bold px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs transition whitespace-nowrap"
        >
          Export Backup
        </button>
        <button
          type="button"
          onClick={onResetPreferences}
          className="flex-1 sm:flex-none bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 font-bold px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs transition whitespace-nowrap"
        >
          Reset Preferences
        </button>
      </div>
    </div>
  );
};