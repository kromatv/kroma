import { lazy } from 'react';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { FilmScene } from '#site/components/scene/film-scene.component';

const LiveTogether = lazy(() =>
  import('#site/components/together/live-together.component').then((mod) => ({
    default: mod.LiveTogether,
  })),
);

/** One film in two homes at the same second. */
export function TogetherScene() {
  return <FilmScene name="together" reel={useReel()} from={7} live={LiveTogether} />;
}
