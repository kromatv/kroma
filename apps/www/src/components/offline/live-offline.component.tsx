import { Kromie } from '@kromatv/kromies';
import { useFrame } from '@react-three/fiber';
import { Device } from '#site/components/devices/device.component';
import { FilmLight } from '#site/components/things/film-light.component';
import { ScreenGlow } from '#site/components/devices/screen-glow.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import { Cabin } from '#site/components/offline/cabin.component';
import { Outside } from '#site/components/offline/outside.component';
import { Passengers, Traveller } from '#site/components/offline/passengers.component';
import type { SceneFilm } from '#site/components/scene/film-scene.component';
import { onStage } from '#site/components/scene/on-stage';
import { useStart } from '#site/components/scene/use-start.hook';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { useReelLight } from '#site/components/things/use-reel-light.hook';
import { TABLET } from '#site/lib/devices/plan';
import { READER } from '#site/lib/offline/cabin';
import { lightTheTray, ON_THE_TRAY } from '#site/lib/offline/tablet';
import type { Framings } from '#site/lib/scene/stage-view';

const FRAMINGS: Framings = {
  wideFrom: 0.8,
  wide: { across: 2.6, tall: 2.65, middle: 0, above: 0.34, aside: -0.25 },
  tall: { across: 1.7, tall: 2.65, middle: 0, above: 0.34, aside: 0 },
};

type OnTheTabletProps = Pick<SceneFilm, 'film' | 'begin'>;

function Tablet({ film, begin }: Readonly<OnTheTabletProps>) {
  const picture = usePlayer(useShot(film), TABLET);
  const light = useReelLight(film);
  useStart(begin);
  useFrame(() => {
    lightTheTray(light());
    picture.play({ done: 0.2 + ((film.currentTime / 60) % 0.7) });
  });
  return (
    <Standing stand={ON_THE_TRAY}>
      <Device of="tablet" />
      <Screen outline={TABLET} picture={picture} />
      <ScreenGlow outline={TABLET} light={light} strength={0.7} />
      <FilmLight light={light} before={0.3} strength={5} />
    </Standing>
  );
}

function EveningLight() {
  return (
    <>
      <pointLight color="#ff9a4e" intensity={5} position={[1.1, 1.1, -0.35]} distance={4} />
      <pointLight color="#8a5cff" intensity={2.4} position={[-0.6, 1.7, 0.1]} distance={3} />
      <pointLight color="#ffe2c4" intensity={9} position={[-0.9, 1.3, 2]} distance={4} />
      <pointLight color="#ffe2c4" intensity={8} position={[-1.7, 1.5, -0.9]} distance={3.4} />
      <pointLight color="#ffd9c0" intensity={1.1} position={[-0.1, -0.5, 1.5]} distance={2.2} />
    </>
  );
}

function Flight(film: Readonly<OnTheTabletProps>) {
  return (
    <>
      <group position={READER} rotation-x={-0.19}>
        <Outside />
      </group>
      <Cabin />
      <EveningLight />
      <Kromie.Set lamps={0.7}>
        <Traveller />
      </Kromie.Set>
      <Kromie.Set hairs={14_000} lamps={0.45}>
        <Passengers />
      </Kromie.Set>
      <Tablet {...film} />
    </>
  );
}

/** A Kromie on a flight of KROMA Airlines, with a film that needs no connection. */
export const LiveOffline = onStage(FRAMINGS, Flight);
