import type { DiscoverEntry } from '@kromatv/client/discovery';
import { posterColors } from '@kromatv/core';
import { CardArt } from '#web/features/requests/discover/card-art.component';
import { heldId } from '#web/features/requests/discover/held-id';
import { useDiscoverCard } from '#web/features/requests/discover/use-discover-card.hook';
import { discoverLink } from '#web/features/requests/discover-link';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';
import { PosterTile } from '#web/shared/ui/posters/poster-tile.component';
import { TileCaption } from '#web/shared/ui/posters/tile-caption.component';

function linkOf(entry: DiscoverEntry) {
  const id = heldId(entry);
  if (!id) {
    return discoverLink(entry);
  }
  return <RouteLink to={entry.kind === 'show' ? '/shows/$id' : '/movies/$id'} params={{ id }} />;
}

/** The card of a title to discover: it opens the title once the library holds it, and the
 * page that describes it until then. */
export function DiscoverCard({ entry, width }: Readonly<{ entry: DiscoverEntry; width?: number }>) {
  const { status, seen, actions } = useDiscoverCard(entry);
  const [from, to] = posterColors(String(entry.tmdbId));
  const { title, kind, year, rating } = entry;
  const art = <CardArt entry={entry} width={width} status={status} />;
  return (
    <PosterTile
      label={title}
      asChild
      width={width}
      background={`linear-gradient(158deg, ${from} 0%, ${to} 70%)`}
      watched={seen}
      actions={actions}
      footer={<TileCaption title={title} kind={kind} year={year} rating={rating} />}
      art={() => art}
    >
      {linkOf(entry)}
    </PosterTile>
  );
}
