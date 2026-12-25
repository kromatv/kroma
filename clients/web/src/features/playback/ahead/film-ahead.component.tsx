import type { ItemId } from '@kromatv/client/media';
import { useCast } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { usePlayerAhead } from '#web/features/playback/ahead/use-player-ahead.hook';
import { useFarAway } from '#web/features/playback/ahead/use-far-away.hook';
import { useStreamAhead } from '#web/features/playback/ahead/use-stream-ahead.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

function StreamAhead({ item }: Readonly<{ item: MovieView }>) {
  useStreamAhead(item);
  return null;
}

function BeginningAhead({ id }: Readonly<{ id: ItemId }>) {
  const { catalogQueries } = useWebRuntime().queries;
  const { data } = useQuery(catalogQueries.film(id));
  const far = useFarAway();
  return far && data ? <StreamAhead key={id} item={data} /> : null;
}

/** Gets the player of `id` ready while the page that offers it is read, and for
 * someone far from the server the beginning of the film too. Draws nothing. */
export function FilmAhead({ id }: Readonly<{ id: ItemId }>) {
  const { active } = useCast();
  const isReady = usePlayerAhead(active ? null : id);
  return isReady && !active ? <BeginningAhead id={id} /> : null;
}
