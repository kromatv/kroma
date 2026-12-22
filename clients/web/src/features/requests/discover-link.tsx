import { type DiscoverEntry, tmdbKindOf } from '@kromatv/client/discovery';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** The anchor to the page that describes a title the library does not hold. */
export function discoverLink({ kind, tmdbId }: Pick<DiscoverEntry, 'kind' | 'tmdbId'>) {
  return (
    <RouteLink
      to="/discover/$type/$tmdbId"
      params={{ type: tmdbKindOf(kind), tmdbId: String(tmdbId) }}
    />
  );
}
