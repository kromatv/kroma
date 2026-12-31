import type { MessageKey } from '@kromatv/i18n';

/** The icon the app is installed with. */
export const FIRST_ICON = 'original';

/** Every icon of the app, in the order they are offered, each called what its files are. */
export const APP_ICON_GROUPS = [
  {
    label: 'appIcon.wheel',
    icons: [
      { id: FIRST_ICON, label: 'appIcon.original' },
      { id: 'full', label: 'appIcon.full' },
      { id: 'beams', label: 'appIcon.beams' },
      { id: 'stage', label: 'appIcon.stage' },
      { id: 'daylight', label: 'appIcon.daylight' },
      { id: 'eclipse', label: 'appIcon.eclipse' },
      { id: 'plush', label: 'appIcon.plush' },
    ],
  },
  {
    label: 'appIcon.kromies',
    icons: [
      { id: 'kromie', label: 'appIcon.kromie' },
      { id: 'hello', label: 'appIcon.hello' },
      { id: 'beanie', label: 'appIcon.beanie' },
      { id: 'crown', label: 'appIcon.crown' },
      { id: 'cap', label: 'appIcon.cap' },
      { id: 'glasses', label: 'appIcon.glasses' },
      { id: 'headphones', label: 'appIcon.headphones' },
      { id: 'stars', label: 'appIcon.stars' },
    ],
  },
] as const satisfies readonly AppIconGroup[];

interface AppIconGroup {
  label: MessageKey;
  icons: readonly { id: string; label: MessageKey }[];
}

export type AppIconId = (typeof APP_ICON_GROUPS)[number]['icons'][number]['id'];

const ids: readonly AppIconId[] = APP_ICON_GROUPS.flatMap(({ icons }) => icons.map(({ id }) => id));

/** The icons a person can change to, in the order they are offered. */
export const OTHER_ICONS: readonly AppIconId[] = ids.filter((id) => id !== FIRST_ICON);

export function isAppIcon(name: string | null | undefined): name is AppIconId {
  return ids.some((id) => id === name);
}
