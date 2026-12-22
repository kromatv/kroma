import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

interface ShownSeason {
  season: TitleSeason | undefined;
  pick: (number: number) => void;
}

const FIRST_SEASON = 1;

function useListedEpisodes(view: TitleView, season: number) {
  const { queries } = useWebRuntime();
  const { data } = useQuery({
    ...queries.discoverQueries.season(view.tmdbId ?? 0, season),
    enabled: view.tmdbId !== null && heldTitle(view) === null,
  });
  return data?.episodes;
}

/** The season of `view` on screen: `openOn` to begin with, or its first. One of
 * a title not on disk has its missing episodes filled in from TMDB. `onLeave`
 * runs before another season takes its place. */
export function useShownSeason(
  view: TitleView,
  { openOn, onLeave }: { openOn: number | undefined; onLeave: () => void },
): ShownSeason {
  const { seasons } = view;
  const [number, setNumber] = useState(openOn ?? seasons[0]?.number ?? FIRST_SEASON);
  const missing = useListedEpisodes(view, number);
  const picked = seasons.find((one) => one.number === number) ?? seasons[0];
  const pick = (next: number) => {
    if (next !== number) {
      onLeave();
      setNumber(next);
    }
  };
  return { season: picked && missing ? { ...picked, missing } : picked, pick };
}
