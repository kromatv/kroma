import type { KromaClient } from '@kromatv/client';
import type { Season, ShowDetail, ShowId } from '@kromatv/client/media';
import { useCallback, useState } from 'react';
import { useAnswer } from '#tv/features/catalog/use-answer.hook';

/** A series as far as the server has answered, and the season on screen. */
export interface ShowSeasonsState {
  detail: ShowDetail | null;
  error: string | null;
  season: Season | null;
  pickSeason: (number: number) => void;
}

const readShow = (client: KromaClient, id: ShowId) => client.media.show(id);

/** The seasons of a series, opened on the first until another is picked. */
export function useShowSeasons(showId: ShowId): ShowSeasonsState {
  const { value: detail, error } = useAnswer(readShow, showId);
  const [picked, setPicked] = useState<{ showId: ShowId; number: number } | null>(null);
  const pickSeason = useCallback((number: number) => setPicked({ showId, number }), [showId]);

  const seasons = detail?.seasons ?? [];
  const chosen = picked?.showId === showId ? picked.number : null;
  const season = seasons.find(({ number }) => number === chosen) ?? seasons[0] ?? null;
  return { detail, error, season, pickSeason };
}
