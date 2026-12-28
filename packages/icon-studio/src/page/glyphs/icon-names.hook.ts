import { useSettledValue } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { iconsOfSet, searchIconify } from '../../library/iconify';
import { STARTERS } from '../../library/starters';
import { searchTabler, type TablerIcons } from '../../library/tabler';

/** Where the picker looks: the icons KROMA is drawn with, brands, or every set
 *  Iconify has. */
export type IconSource = 'tabler' | 'brands' | 'all';

/** The icons a search found, or what to say instead. */
export type FoundIcons = { names: readonly string[] } | { waiting: true } | { nothing: string };

const BRANDS = 'simple-icons';
const PAUSE_MS = 300;

const named = (names: readonly string[], query: string) => {
  const wanted = query.trim().toLowerCase().replaceAll(/\s+/g, '');
  return names.filter((name) => name.replace(`${BRANDS}:`, '').includes(wanted));
};

function startersFirst(tabler: TablerIcons): string[] {
  const names = STARTERS.map((name) => `tabler:${name}`);
  return [...new Set([...names, ...searchTabler(tabler, '')])];
}

const LOOKUPS = {
  brands: async (query: string) => named(await iconsOfSet(BRANDS, fetch), query),
  all: (query: string) => searchIconify(query, fetch),
} as const;

function useRemoteNames(source: IconSource, query: string): FoundIcons {
  const settled = useSettledValue(query.trim(), PAUSE_MS);
  const [found, setFound] = useState<FoundIcons>({ waiting: true });
  useEffect(() => {
    if (source === 'tabler' || (source === 'all' && settled === '')) {
      return undefined;
    }
    let current = true;
    const show = (next: FoundIcons) => (current ? setFound(next) : undefined);
    show({ waiting: true });
    LOOKUPS[source](settled).then(
      (names) => show({ names }),
      (error: unknown) =>
        show({ nothing: error instanceof Error ? error.message : 'the search failed' }),
    );
    return () => {
      current = false;
    };
  }, [source, settled]);
  return found;
}

/** The names `query` finds in `source`, the closest first. */
export function useIconNames(tabler: TablerIcons, source: IconSource, query: string): FoundIcons {
  const remote = useRemoteNames(source, query);
  if (source === 'tabler') {
    return { names: query.trim() === '' ? startersFirst(tabler) : searchTabler(tabler, query) };
  }
  return source === 'all' && query.trim() === ''
    ? { nothing: 'Type a word to search more than 200,000 icons, from every set Iconify has.' }
    : remote;
}
