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
      { id: 'love', label: 'appIcon.love' },
      { id: 'starstruck', label: 'appIcon.starstruck' },
      { id: 'laugh', label: 'appIcon.laugh' },
      { id: 'amazed', label: 'appIcon.amazed' },
      { id: 'cheeky', label: 'appIcon.cheeky' },
      { id: 'tears', label: 'appIcon.tears' },
      { id: 'grumpy', label: 'appIcon.grumpy' },
      { id: 'scared', label: 'appIcon.scared' },
      { id: 'asleep', label: 'appIcon.asleep' },
      { id: 'cinema', label: 'appIcon.cinema' },
      { id: 'glasses', label: 'appIcon.glasses' },
      { id: 'headphones', label: 'appIcon.headphones' },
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

const known: ReadonlySet<string> = new Set(ids);

export function isAppIcon(name: string | null | undefined): name is AppIconId {
  return typeof name === 'string' && known.has(name);
}
