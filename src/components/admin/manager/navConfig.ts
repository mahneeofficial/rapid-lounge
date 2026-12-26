export type AdminTab =
  | 'bar'
  | 'tabs'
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
  | 'issues'
  | 'live'
  | 'audit'
  | 'analytics'
  | 'feedback'
  | 'settings';

export interface NavItem {
  id: AdminTab;
  icon: string;
  label: string;
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Live Operations',
    items: [
      { id: 'bar', icon: '🍹', label: 'Bar Dispatch KDS' },
      { id: 'tabs', icon: '🧾', label: 'Open Table Tabs' },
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
      { id: 'issues', icon: '🛠️', label: 'Staff Issues' },
      { id: 'backoffice', icon: '🗂️', label: 'Back-Office' },
      { id: 'audit', icon: '📑', label: 'Shift Closing' },
      { id: 'analytics', icon: '📊', label: 'Peak Heatmap' },
      { id: 'feedback', icon: '⭐', label: 'AI Feedback' },
      { id: 'settings', icon: '⚙️', label: 'Settings & 2FA' },
    ],
  },
];

export const ALL_TABS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export const VIBE_PRESETS = [
  '🔥 Packed & Lit - Doors Open!',
  '🍹 Happy Hour Live Now!',
  '🎶 DJ On Deck - Come Through',
  '✨ Chill Lounge Mode',
  '🔒 Private Event Tonight',
];