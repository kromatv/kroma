import { lazy } from 'react';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { FilmScene } from '#site/components/scene/film-scene.component';

const LiveContinue = lazy(() =>
  import('#site/components/continue/live-continue.component').then((mod) => ({
    default: mod.LiveContinue,
  })),
);

/** A film that goes from a television to a phone. */
export function ContinueScene() {
  return <FilmScene name="continue" reel={useReel()} from={1} live={LiveContinue} />;
}
