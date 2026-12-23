import { lazy } from 'react';
import type { useReel } from '#site/components/cinema/use-reel.hook';
import { SceneView } from '#site/components/scene/scene-view.component';
import { picture } from '#site/lib/pictures';
import { SCENES } from '#site/lib/reel';
import { m } from '#site/paraglide/messages';

const LiveMarquee = lazy(() =>
  import('#site/components/marquee/live-marquee.component').then((mod) => ({
    default: mod.LiveMarquee,
  })),
);

const MENUS = SCENES.map(({ id }) => picture(`menu-${id}`));

export type MarqueeSceneProps = Pick<
  ReturnType<typeof useReel>,
  'lamp' | 'film' | 'setFilm' | 'begin' | 'isHeld' | 'scene'
>;

function Still() {
  return (
    <picture>
      <source media="(max-width: 40rem)" srcSet={picture('marquee-tall')} />
      <img src={picture('marquee')} alt="" fetchPriority="high" />
    </picture>
  );
}

/** The name of KROMA on a stage, with KROMA on the television behind it. */
export function MarqueeScene({ lamp, film, setFilm, scene, ...reel }: Readonly<MarqueeSceneProps>) {
  return (
    <div className="relative">
      <span ref={lamp} aria-hidden className="absolute left-1/2 top-[38%]" />
      <video ref={setFilm} muted loop playsInline preload="none" aria-hidden className="reel">
        <source src="/reel/films-960.mp4" type="video/mp4" media="(max-width: 700px)" />
        <source src="/reel/films-1920.mp4" type='video/mp4; codecs="av01.0.08M.10"' />
        <source src="/reel/films-1440.mp4" type="video/mp4" />
      </video>
      <SceneView className="marquee-scene" label={m.home_stage_alt()} picture={<Still />}>
        {film && (
          <LiveMarquee
            film={film}
            menus={MENUS}
            on={SCENES.indexOf(scene)}
            light={scene.light}
            {...reel}
          />
        )}
      </SceneView>
    </div>
  );
}
