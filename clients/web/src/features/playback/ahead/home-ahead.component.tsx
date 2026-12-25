import { useQuery } from '@tanstack/react-query';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { useSettled } from '#web/features/playback/ahead/use-settled.hook';
import { useTitlePointedAt } from '#web/features/playback/ahead/use-title-pointed-at.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const SETTLED_MS = 4000;

/** Gets ready the title the viewer left last, once the home page has had the line
 * to itself and as long as they point at no other. Draws nothing. */
export function HomeAhead() {
  const { userQueries } = useWebRuntime().queries;
  const isSettled = useSettled(SETTLED_MS);
  const pointed = useTitlePointedAt();
  const { data: started } = useQuery(userQueries.continueWatching());
  const left = started?.[0]?.item.id;
  return isSettled && !pointed && left ? <FilmAhead id={left} /> : null;
}
