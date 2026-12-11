import { moduleWords } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import type { SlotName } from '@kromatv/module-sdk';

/** Where a module says it shows up: the places in the app it fills, by slot
 *  name, and the points it answers. */
export interface PlaceSource {
  ui?: Readonly<Record<string, unknown>> | null;
  contributes?: readonly { point: string }[] | null;
}

/** One place in the app a module shows up in. `key` is the slot's name, or
 *  `home-row` for the rows it adds to the home page. */
export interface ModulePlace {
  key: string;
  label: string;
}

/** What a place is named with: the translator, and a module's name by its id,
 *  for a slot another module opens. */
export interface PlaceWords {
  t: Translate;
  nameOf: (id: string) => string | undefined;
}

const HOME_ROWS = 'home-row';

const PANEL_PLACES: Record<SlotName, MessageKey> = {
  'requests.detail': 'admin.modulePlaces.requestDetails',
  'requests.episode.progress': 'admin.modulePlaces.requestEpisodes',
  'monitoring.detail': 'admin.modulePlaces.titlePage',
  'monitoring.search': 'admin.modulePlaces.searchButtons',
  'library.upgrades': 'admin.modulePlaces.upgradesTab',
};

const CORE_PLACES = new Map<string, MessageKey>([
  [HOME_ROWS, 'admin.modulePlaces.homeRows'],
  ['title.actions', 'admin.modulePlaces.titleActions'],
  ['episode.actions', 'admin.modulePlaces.episodeActions'],
  ...Object.entries(PANEL_PLACES),
]);

const CORE_ORDER = [...CORE_PLACES.keys()];

const definerOf = (slot: string): string | null =>
  slot.includes('/') ? slot.slice(0, slot.indexOf('/')) : null;

function rank(key: string): number {
  const core = CORE_ORDER.indexOf(key);
  if (core >= 0) {
    return core;
  }
  return CORE_ORDER.length + (definerOf(key) ? 0 : 1);
}

/** An admin's name for one place, by its key. A slot another module opens is
 *  named after that module, by its id when `nameOf` does not know it, and a
 *  slot this client does not know is named by its own name. */
export function placeLabel(key: string, { t, nameOf }: PlaceWords): string {
  const core = CORE_PLACES.get(key);
  if (core) {
    return t(core);
  }
  const definer = definerOf(key);
  if (definer) {
    return t('admin.modulePlaces.moduleSlot', { name: nameOf(definer) ?? definer });
  }
  return t('admin.modulePlaces.other', { slot: key });
}

/** The keys of every place a module shows up in, each once. */
export function placeKeys(source: PlaceSource): string[] {
  const home = (source.contributes ?? []).some(({ point }) => point === HOME_ROWS);
  return [...new Set([...(home ? [HOME_ROWS] : []), ...Object.keys(source.ui ?? {})])];
}

/** Places named and in the order an admin meets them: the home page, the More
 *  menus, the core's pages, the pages of other modules, then the places this
 *  client does not know. */
export const orderedPlaces = (keys: Iterable<string>, words: PlaceWords): ModulePlace[] =>
  [...new Set(keys)]
    .sort((a, b) => rank(a) - rank(b))
    .map((key) => ({ key, label: placeLabel(key, words) }));

/** {@link orderedPlaces}, with two places named alike said once. */
export function namedPlaces(keys: Iterable<string>, words: PlaceWords): ModulePlace[] {
  const labels = new Set<string>();
  return orderedPlaces(keys, words).filter(({ label }) => {
    if (labels.has(label)) {
      return false;
    }
    labels.add(label);
    return true;
  });
}

/** Where a module shows up, named for an admin, in the order an admin meets
 *  the places. Empty for a module that fills none. */
export const modulePlaces = (source: PlaceSource, words: PlaceWords): ModulePlace[] =>
  namedPlaces(placeKeys(source), words);

/** A module a place can be named after: its id, its name and its words in
 *  other languages. */
export type NamedModule = Parameters<typeof moduleWords>[0] & { id: string };

/** A module's name in `locale`, by its id, among `modules`. */
export function nameAmong(modules: readonly NamedModule[], locale: string): PlaceWords['nameOf'] {
  return (id) => {
    const found = modules.find((module) => module.id === id);
    return found ? moduleWords(found, locale).name : undefined;
  };
}
