export type SettingsSection = 'profile' | 'security' | 'operations' | 'alerts' | 'backup';

export const ADMIN_AVATAR_STORAGE_KEY = 'rl_admin_avatar';

export const SETTINGS_NAV_ITEMS: { key: SettingsSection; label: string; icon: string }[] = [
  { key: 'profile', label: 'Profile', icon: '👤' },
  { key: 'security', label: 'Security & 2FA', icon: '🔐' },
  { key: 'operations', label: 'Operations', icon: '⚙️' },
  { key: 'alerts', label: 'Alerts', icon: '🔔' },
  { key: 'backup', label: 'Backup', icon: '💾' },
];