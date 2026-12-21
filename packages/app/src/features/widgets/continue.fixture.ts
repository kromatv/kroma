import { createKromaClient } from '@kromatv/client';
import { ContinueItem, type MediaItem } from '@kromatv/client/media';
import { film } from '#app/shared/catalog/film.fixture';

const MINUTE = 60_000;

export const client = createKromaClient({ baseUrl: 'https://nas.test' });

export function episode(id: string, show: string, [season, number]: [number, number]): MediaItem {
  return film(id, `${show} ${season}x${number}`, {
    kind: 'episode',
    showId: `sh_${id}`,
    showTitle: show,
    season,
    episode: number,
  });
}

export function resume(item: MediaItem, minutes: number, of: number): ContinueItem {
  return ContinueItem.parse({
    item,
    positionMs: minutes * MINUTE,
    durationMs: of * MINUTE,
    updatedAt: '2026-12-18T10:00:00Z',
  });
}

export const WATCHING = [
  resume(episode('ep_bear', 'The Bear', [2, 7]), 18, 41),
  resume(film('mv_dune', 'Dune: Part Two'), 72, 166),
  resume(episode('ep_shogun', 'Shogun', [1, 4]), 0, 58),
  resume(film('mv_blade', 'Blade Runner 2049'), 40, 164),
  resume(film('mv_heat', 'Heat'), 30, 170),
];
