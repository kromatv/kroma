import type { CommandItem } from './command-list';

const SUGGESTED = [
  ['calendar', 'Calendar', 'calendar'],
  ['emoji', 'Search Emoji', 'mood-smile'],
  ['calculator', 'Calculator', 'calculator'],
] as const;

export const PLAIN_SUGGESTIONS: CommandItem[] = SUGGESTED.map(([id, label]) => ({
  id,
  label,
  group: 'Suggestions',
}));

export const SUGGESTIONS: CommandItem[] = SUGGESTED.map(([id, label, icon]) => ({
  id,
  label,
  icon,
  group: 'Suggestions',
}));

export const SETTINGS: CommandItem[] = [
  { id: 'profile', label: 'Profile', group: 'Settings', icon: 'user', shortcut: '⌘P' },
  { id: 'billing', label: 'Billing', group: 'Settings', icon: 'credit-card', shortcut: '⌘B' },
  { id: 'settings', label: 'Settings', group: 'Settings', icon: 'settings', shortcut: '⌘S' },
];

const NAVIGATION: CommandItem[] = [
  { id: 'home', label: 'Home', icon: 'home', shortcut: '⌘H' },
  { id: 'inbox', label: 'Inbox', icon: 'inbox', shortcut: '⌘I' },
  { id: 'documents', label: 'Documents', icon: 'file-text', shortcut: '⌘D' },
  { id: 'folders', label: 'Folders', icon: 'folder', shortcut: '⌘F' },
];

const ACTIONS: CommandItem[] = [
  { id: 'new-file', label: 'New File', icon: 'plus', shortcut: '⌘N' },
  { id: 'new-folder', label: 'New Folder', icon: 'folder-plus', shortcut: '⇧⌘N' },
  { id: 'copy', label: 'Copy', icon: 'copy', shortcut: '⌘C' },
  { id: 'cut', label: 'Cut', icon: 'scissors', shortcut: '⌘X' },
  { id: 'paste', label: 'Paste', icon: 'clipboard', shortcut: '⌘V' },
  { id: 'delete', label: 'Delete', icon: 'trash', shortcut: '⌫' },
];

const VIEW: CommandItem[] = [
  { id: 'grid', label: 'Grid View', icon: 'layout-grid' },
  { id: 'list', label: 'List View', icon: 'list' },
  { id: 'zoom-in', label: 'Zoom In', icon: 'zoom-in', shortcut: '⌘+' },
  { id: 'zoom-out', label: 'Zoom Out', icon: 'zoom-out', shortcut: '⌘-' },
];

const ACCOUNT: CommandItem[] = [
  { id: 'profile', label: 'Profile', icon: 'user', shortcut: '⌘P' },
  { id: 'billing', label: 'Billing', icon: 'credit-card', shortcut: '⌘B' },
  { id: 'settings', label: 'Settings', icon: 'settings', shortcut: '⌘S' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'help', label: 'Help & Support', icon: 'help-circle' },
];

const TOOLS: CommandItem[] = [
  { id: 'calculator', label: 'Calculator', icon: 'calculator' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'image-editor', label: 'Image Editor', icon: 'photo' },
  { id: 'code-editor', label: 'Code Editor', icon: 'code' },
];

const filed = (group: string, items: readonly CommandItem[]): CommandItem[] =>
  items.map((item) => ({ ...item, id: `${group}/${item.id}`, group }));

export const MANY: CommandItem[] = [
  ...filed('Navigation', NAVIGATION),
  ...filed('Actions', ACTIONS),
  ...filed('View', VIEW),
  ...filed('Account', ACCOUNT),
  ...filed('Tools', TOOLS),
];
