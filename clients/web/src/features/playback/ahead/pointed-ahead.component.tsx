import { ItemId, ShowId } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { useFarAway } from '#web/features/playback/ahead/use-far-away.hook';
import { useTitlePointedAt } from '#web/features/playback/ahead/use-title-pointed-at.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

function ShowAhead({ id }: Readonly<{ id: ShowId }>) {
  const { catalogQueries } = useWebRuntime().queries;
  const { data } = useQuery({ ...catalogQueries.showBundle(id), staleTime: 'static' });
  return data?.upNext ? <FilmAhead id={data.upNext.item.id} /> : null;
}

/** Gets ready the title the viewer points at, on any page, before they open it or
 * press Play, for someone far from the server. Draws nothing. */
export function PointedAhead() {
  const title = useTitlePointedAt();
  const far = useFarAway();
  if (!far || !title) {
    return null;
  }
  return title.kind === 'shows' ? (
    <ShowAhead id={ShowId.parse(title.id)} />
  ) : (
    <FilmAhead id={ItemId.parse(title.id)} />
  );
}
