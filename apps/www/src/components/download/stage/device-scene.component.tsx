import { lazy } from 'react';
import { NowPlaying } from '#site/components/cinema/now-playing.component';
import { Reel } from '#site/components/cinema/reel.component';
import { useReel } from '#site/components/cinema/use-reel.hook';
import { useStaging } from '#site/components/download/stage/use-staging.hook';
import { SceneView } from '#site/components/scene/scene-view.component';
import { STAGE_FILMS, type StageId } from '#site/lib/download-stage/plan';
import { picture } from '#site/lib/pictures';
import { SCENES } from '#site/lib/reel';
import { m } from '#site/paraglide/messages';

const LiveStage = lazy(() =>
  import('#site/components/download/stage/live-stage.component').then((mod) => ({
    default: mod.LiveStage,
  })),
);

/** The device that was chosen, with KROMA on it. */
export function DeviceScene({ stage }: Readonly<{ stage: StageId }>) {
  const { film, setFilm, begin, ...playing } = useReel();
  const { shown, isDark, onArrive } = useStaging(stage);
  return (
    <div className={isDark ? 'device-stage device-stage-dark' : 'device-stage'}>
      <Reel ref={setFilm} />
      <SceneView
        className="device-scene"
        picture={<img src={picture(`stage-${shown}`)} alt="" loading="lazy" />}
      >
        {film && (
          <LiveStage
            stage={shown}
            onArrive={onArrive}
            film={film}
            begin={begin}
            on={SCENES.indexOf(playing.scene)}
          />
        )}
      </SceneView>
      <div className="device-caption">
        {STAGE_FILMS[shown] === 'reel' && <NowPlaying {...playing} />}
        {STAGE_FILMS[shown] === 'still' && m.home_hero_credit()}
      </div>
    </div>
  );
}
