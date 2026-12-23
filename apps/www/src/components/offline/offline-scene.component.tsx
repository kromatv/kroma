import { lazy } from 'react';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { FilmScene } from '#site/components/scene/film-scene.component';

const LiveOffline = lazy(() =>
  import('#site/components/offline/live-offline.component').then((mod) => ({
    default: mod.LiveOffline,
  })),
);

/** A film on a plane. */
export function OfflineScene() {
  return <FilmScene name="offline" reel={useReel()} from={12.5} live={LiveOffline} />;
}
