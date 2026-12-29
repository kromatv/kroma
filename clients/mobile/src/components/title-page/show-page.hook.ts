import type { ItemId, ProgressEntry, Season, ShowId } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';
import { useModuleEntries } from '#mobile/lib/module-entries.hook';
import { useShowOrKept } from '#mobile/lib/offline/kept-title.hook';
import { useClient } from '#mobile/lib/session';
import { useChosenSeason } from './chosen-season.hook';
import { useUpNext } from './up-next.hook';

const NO_SEASONS: Season[] = [];

/** What the viewer has seen of a series, by episode. */
export interface SeenEpisodes {
  progress: ReadonlyMap<ItemId, ProgressEntry>;
  watched: ReadonlySet<ItemId>;
}

function useSeenEpisodes(): SeenEpisodes {
  const { playback } = useClient().query;
  const progress = useQuery({ ...playback.progress(), staleTime: 30_000 });
  const watched = useQuery({ ...playback.watched(), staleTime: 60_000 });
  return {
    progress: new Map((progress.data ?? []).map((entry) => [entry.itemId, entry])),
    watched: new Set(watched.data),
  };
}

/** All that the page of a series reads, asked at once, and the season on
 *  screen. `detail` is the series to draw, which the phone may have kept: without
 *  a season while `isAwaited`, the server being asked for them. */
export function useShowPage(id: ShowId) {
  const client = useClient();
  const lookup = useQuery(client.query.media.show(id));
  const { title: detail, isAwaited } = useShowOrKept(id, lookup);
  const upNext = useUpNext(id);
  const seen = useSeenEpisodes();
  const modules = useModuleEntries('show', id);
  const seasons = useChosenSeason(detail?.seasons ?? NO_SEASONS);
  return { lookup, detail, isAwaited, upNext, seen, modules, seasons };
}
