import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { useSettled } from '#web/features/playback/ahead/use-settled.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const SETTLED_MS = 4000;

/** Gets ready what is likely played from the home page: the title whose Play the
 * viewer points at, and until then the one they left last, once the page has had
 * the line to itself. Draws nothing. */
export function HomeAhead() {
  const { catalogQueries, userQueries } = useWebRuntime().queries;
  const [openedAt] = useState(Date.now);
  const isSettled = useSettled(SETTLED_MS);
  const { data: lastPointed, dataUpdatedAt } = useQuery(catalogQueries.pointedAt());
  const { data: started } = useQuery(userQueries.continueWatching());
  const pointed = dataUpdatedAt >= openedAt ? lastPointed : null;
  const left = isSettled ? started?.[0]?.item.id : null;
  const id = pointed ?? left;
  return id ? <FilmAhead id={id} /> : null;
}
