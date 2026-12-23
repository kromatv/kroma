import { lazy } from 'react';
import { FilmScene, type FilmSceneProps } from '#site/components/scene/film-scene.component';

const LiveMood = lazy(() =>
  import('#site/components/mood/live-mood.component').then((mod) => ({ default: mod.LiveMood })),
);

/** A television between two lamps that follow its film. */
export function MoodScene({ reel }: Readonly<Pick<FilmSceneProps, 'reel'>>) {
  return <FilmScene name="mood" reel={reel} from={22.2} live={LiveMood} />;
}
