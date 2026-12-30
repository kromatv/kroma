import type { KromaClient } from '@kromatv/client';
import type { Season, ShowDetail, ShowId } from '@kromatv/client/media';
import { useState } from 'react';
import { useAnswer } from '#tv/shared/use-answer.hook';

/** A series as far as the server has answered, and the season on screen. */
export interface ShowSeasonsState {
  detail: ShowDetail | null;
  seasons: Season[];
  error: string | null;
  season: Season | null;
  pickSeason: (number: number) => void;
}

const readShow = (client: KromaClient, id: ShowId) => client.media.show(id);

/** The seasons of a series, on the one numbered `opening`, or on the first, until another is
 *  picked. */
export function useShowSeasons(showId: ShowId, opening?: number | null): ShowSeasonsState {
  const { value: detail, error } = useAnswer(readShow, showId);
  const [picked, setPicked] = useState<{ showId: ShowId; number: number } | null>(null);
  const pickSeason = (number: number) => setPicked({ showId, number });

  const seasons = detail?.seasons ?? [];
  const chosen = picked?.showId === showId ? picked.number : opening;
  const season = seasons.find(({ number }) => number === chosen) ?? seasons[0] ?? null;
  return { detail, seasons, error, season, pickSeason };
}
