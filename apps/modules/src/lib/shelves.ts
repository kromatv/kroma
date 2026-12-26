import { MODULE_CATEGORIES, type ModuleCategory } from '@kromatv/registry';
import type { IconName } from '@kromatv/ui/kit/atoms/icon';
import type { ListedModule } from '#site/lib/listed-module';
import { SETUP_OFFER } from '#site/lib/setup-offer';

/** How a shelf is named and drawn. */
export interface ShelfFace {
  title: string;
  icon: IconName;
}

/** One shelf of the store and the modules on it. */
export interface StockedShelf extends ShelfFace {
  modules: readonly ListedModule[];
}

const FACES: Readonly<Record<ModuleCategory, ShelfFace>> = {
  playback: { title: 'Playback', icon: 'player-play' },
  library: { title: 'Library', icon: 'books' },
  downloads: { title: 'Downloads', icon: 'download' },
  devices: { title: 'Devices and home', icon: 'device-tv' },
  network: { title: 'Network', icon: 'world' },
  migration: { title: 'Moving to KROMA', icon: 'transfer-in' },
};
const OTHER: ShelfFace = { title: 'More modules', icon: 'puzzle' };
const FEATURED = 3;

const categoryOf = ({ category }: Pick<ListedModule, 'category'>) =>
  MODULE_CATEGORIES.find((known) => known === category);

/** The shelf a module stands on: its category's, or the last one when it names
 *  none this site knows. */
export function shelfOf(module: Pick<ListedModule, 'category'>): ShelfFace {
  const category = categoryOf(module);
  return category ? FACES[category] : OTHER;
}

const serves = ({ library }: ListedModule) => Number(library ?? false);

function inReadingOrder(modules: readonly ListedModule[]): ListedModule[] {
  return [...modules].sort((a, b) => serves(a) - serves(b) || a.name.localeCompare(b.name));
}

/** The shelves that hold something, each sorted by name, a module that only
 *  serves other modules last. */
export function shelvesOf(modules: readonly ListedModule[]): StockedShelf[] {
  const sorted = inReadingOrder(modules);
  return [...Object.values(FACES), OTHER]
    .map(({ title, icon }) => ({
      title,
      icon,
      modules: sorted.filter((module) => shelfOf(module).title === title),
    }))
    .filter((shelf) => shelf.modules.length > 0);
}

/** The modules the front of the store shows large: the first ones a new server
 *  is offered. */
export const featuredIn = (modules: readonly ListedModule[]): ListedModule[] =>
  SETUP_OFFER.flatMap((id) => modules.find((module) => module.id === id) ?? []).slice(0, FEATURED);
