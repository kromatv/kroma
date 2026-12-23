import { lazy } from 'react';
import type { useReel } from '#site/components/cinema/use-reel.hook';
import { SceneView } from '#site/components/scene/scene-view.component';
import { picture } from '#site/lib/pictures';
import { SCENES } from '#site/lib/reel';
import { m } from '#site/paraglide/messages';

const LiveTelevision = lazy(() =>
  import('#site/components/television/live-television.component').then((mod) => ({
    default: mod.LiveTelevision,
  })),
);

const MENUS = SCENES.map(({ id }) => picture(`menu-${id}`));

export type TelevisionSceneProps = Pick<
  ReturnType<typeof useReel>,
  'film' | 'setFilm' | 'begin' | 'isHeld' | 'scene'
>;

/** KROMA on a television, playing the reel. */
export function TelevisionScene({ film, setFilm, scene, ...reel }: Readonly<TelevisionSceneProps>) {
  return (
    <div className="relative">
      <video ref={setFilm} muted loop playsInline preload="none" aria-hidden className="reel">
        <source src="/reel/films-960.mp4" type="video/mp4" media="(max-width: 700px)" />
        <source src="/reel/films-1920.mp4" type='video/mp4; codecs="av01.0.08M.10"' />
        <source src="/reel/films-1440.mp4" type="video/mp4" />
      </video>
      <SceneView
        className="television-scene"
        label={m.home_stage_alt()}
        picture={<img src={picture('television')} alt="" loading="lazy" />}
      >
        {film && <LiveTelevision film={film} menus={MENUS} on={SCENES.indexOf(scene)} {...reel} />}
      </SceneView>
    </div>
  );
}
