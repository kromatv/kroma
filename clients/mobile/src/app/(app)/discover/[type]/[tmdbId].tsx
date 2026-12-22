import { TmdbKind } from '@kromatv/client/discovery';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { routeParam } from '#mobile/lib/nav';
import { DiscoverScreen } from '#mobile/screens/discover-screen.component';

export default function DiscoverRoute() {
  const params = useLocalSearchParams<{ type?: string; tmdbId?: string }>();
  const kind = TmdbKind.safeParse(routeParam(params.type));
  const tmdbId = Number(routeParam(params.tmdbId));
  if (!(kind.success && Number.isFinite(tmdbId))) {
    return <Redirect href="/" />;
  }
  return <DiscoverScreen kind={kind.data} tmdbId={tmdbId} />;
}
