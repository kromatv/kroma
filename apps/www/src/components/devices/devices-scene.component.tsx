import { lazy } from 'react';
import { Reel } from '#site/components/cinema/reel.component';
import type { useReel } from '#site/components/cinema/use-reel.hook';
import { SceneView } from '#site/components/scene/scene-view.component';
import { Still } from '#site/components/scene/still.component';
import { SCENES } from '#site/lib/reel';
import { m } from '#site/paraglide/messages';

const LiveDevices = lazy(() =>
  import('#site/components/devices/live-devices.component').then((mod) => ({
    default: mod.LiveDevices,
  })),
);

export type DevicesSceneProps = Pick<
  ReturnType<typeof useReel>,
  'film' | 'setFilm' | 'begin' | 'isHeld' | 'scene'
>;

/** KROMA on every kind of screen, playing the reel. */
export function DevicesScene({ film, setFilm, scene, ...reel }: Readonly<DevicesSceneProps>) {
  return (
    <div className="relative">
      <Reel ref={setFilm} size="large" />
      <SceneView
        className="devices-scene"
        label={m.home_stage_alt()}
        picture={<Still of="devices" isFirst />}
      >
        {film && <LiveDevices film={film} on={SCENES.indexOf(scene)} {...reel} />}
      </SceneView>
    </div>
  );
}
