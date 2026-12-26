import type { ModuleAbout, StoreCatalog, StoreModule } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

/** The shelf a module of the store stands on: its category, or the last one
 *  when it names none. */
export type Shelf = NonNullable<ModuleAbout['category']> | 'other';

/** How each shelf is named and drawn. */
export const SHELF: Readonly<Record<Shelf, { title: MessageKey; icon: IconName }>> = {
  playback: { title: 'admin.moduleStore.shelfPlayback', icon: 'player-play' },
  library: { title: 'admin.moduleStore.shelfLibrary', icon: 'books' },
  downloads: { title: 'admin.moduleStore.shelfDownloads', icon: 'download' },
  devices: { title: 'admin.moduleStore.shelfDevices', icon: 'device-tv' },
  network: { title: 'admin.moduleStore.shelfNetwork', icon: 'world' },
  migration: { title: 'admin.moduleStore.shelfMigration', icon: 'transfer-in' },
  other: { title: 'admin.moduleStore.shelfOther', icon: 'puzzle' },
};

const ORDER: readonly Shelf[] = [
  'playback',
  'library',
  'downloads',
  'devices',
  'network',
  'migration',
  'other',
];

const FEATURED = 3;
const ACCENTS = /[\u0300-\u036f]/g;

/** One shelf of the store and the modules on it. */
export interface StockedShelf {
  shelf: Shelf;
  modules: readonly StoreModule[];
}

/** The shelf of a module that says it is in `category`. */
export const shelfOf = (category: ModuleAbout['category']): Shelf => category ?? 'other';

function inReadingOrder(modules: readonly StoreModule[], locale: string): StoreModule[] {
  const nameOf = (m: StoreModule) => moduleWords(m, locale).name;
  return [...modules].sort(
    (a, b) => Number(a.library) - Number(b.library) || nameOf(a).localeCompare(nameOf(b), locale),
  );
}

/** The shelves that hold something, each sorted by the names the reader sees,
 *  a module that only serves other modules last. */
export function shelvesOf(modules: readonly StoreModule[], locale: string): StockedShelf[] {
  const sorted = inReadingOrder(modules, locale);
  return ORDER.map((shelf) => ({
    shelf,
    modules: sorted.filter((m) => shelfOf(m.category) === shelf),
  })).filter((stocked) => stocked.modules.length > 0);
}

const lacks = (m: StoreModule) => m.compatible && !m.installedVersion && !m.library;

/** The modules the front of the store shows: those the official registry
 *  suggests to a new server, in its order, what this one lacks first. A server
 *  that has them all is shown the others it lacks before those it holds. */
export function featuredIn({ setup, modules }: StoreCatalog): StoreModule[] {
  const suggested = setup.flatMap((id) => modules.find((m) => m.id === id) ?? []);
  const ranked = [
    ...suggested.filter(lacks),
    ...modules.filter((m) => m.official && lacks(m)),
    ...suggested.filter((m) => m.installedVersion),
  ];
  return [...new Set(ranked)].slice(0, FEATURED);
}

const plain = (text: string) => text.normalize('NFD').replace(ACCENTS, '').toLowerCase();

type Findable = Parameters<typeof moduleWords>[0] & { id: string; author?: string | null };

/** The modules whose words answer `query`, in the reader's language or in
 *  English, whatever its case and its accents. Its author and its id count. */
export function foundIn<M extends Findable>(
  modules: readonly M[],
  query: string,
  locale: string,
): readonly M[] {
  const wanted = plain(query.trim());
  if (!wanted) {
    return modules;
  }
  return modules.filter((m) => {
    const said = Object.values(moduleWords(m, locale));
    const words = [m.id, m.author, m.name, m.description, m.tagline, ...said];
    return words.some((word) => word && plain(word).includes(wanted));
  });
}
