import { Kromie } from '@kromatv/kromies';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { DirectionalLight } from 'three';
import type { SceneFilm } from '#site/components/scene/film-scene.component';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { onStage } from '#site/components/scene/on-stage';
import { FloorLamp } from '#site/components/things/floor-lamp.component';
import { Television } from '#site/components/things/television.component';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { TV } from '#site/lib/devices/plan';
import { FRAMINGS, LAMP, Lamps } from '#site/lib/mood/room';
import { shapeOf } from '#site/lib/scene/stage-view';

const WARM = '#ffb56b';

/** How long the room is seen in the light of its lamps, in milliseconds. */
const FILM_STARTS_AFTER = 1800;

export type LiveMoodProps = Pick<SceneFilm, 'film' | 'begin' | 'isPlaying'>;

function useStart(begin: LiveMoodProps['begin']) {
  useEffect(() => {
    let stop = () => {};
    const start = setTimeout(() => {
      stop = begin();
    }, FILM_STARTS_AFTER);
    return () => {
      clearTimeout(start);
      stop();
    };
  }, [begin]);
}

/** What the lamps give to those who sit before them. */
function Warmth({ lamps }: Readonly<{ lamps: Lamps }>) {
  const light = useRef<DirectionalLight>(null);
  useFrame(() => {
    if (light.current) {
      light.current.intensity = 0.75 + 2.1 * lamps.light.current;
    }
  });
  return <directionalLight ref={light} color="#ffe3c2" position={[0.6, 2.2, 4]} />;
}

function Watching({ side }: Readonly<{ side: number }>) {
  return (
    <Kromie.Set hairs={30_000} lamps={0.45}>
      <group position={[-side + 0.32, 0, 0.75]} rotation-y={0.45}>
        <Kromie.Root who="pop" mood="joy" move="sit">
          <Kromie.Popcorn />
        </Kromie.Root>
      </group>
      <group position={[side - 0.36, 0, 0.7]} rotation-y={-0.5}>
        <Kromie.Root who="azu" mood="happy" move="sit">
          <Kromie.CinemaGlasses />
        </Kromie.Root>
      </group>
    </Kromie.Set>
  );
}

function Room({ film, isPlaying, begin }: Readonly<LiveMoodProps>) {
  const side = LAMP[shapeOf(useThree(({ size }) => size.width / size.height))];
  const picture = usePlayer(useShot(film), TV);
  const lamps = useMemo(() => new Lamps(), []);
  const bar = useRef(1);
  useStart(begin);
  useFrame((_, seconds) => {
    lamps.follow({ isPlaying, seconds });
    bar.current = isPlaying ? Math.max(0, bar.current - seconds) : 1;
    picture.play({ done: 0.3 + ((film.currentTime / 60) % 0.6), bar: bar.current });
  });
  return (
    <>
      <MirrorFloor wide={12} deep={8} />
      <group position-z={-0.3}>
        <Television picture={picture} />
      </group>
      <group position={[-side, 0, -0.2]}>
        <FloorLamp color={WARM} tall={1.42} light={lamps.light} />
      </group>
      <group position={[side, 0, -0.2]}>
        <FloorLamp color={WARM} tall={1.42} light={lamps.light} />
      </group>
      <Warmth lamps={lamps} />
      <Watching side={side} />
    </>
  );
}

/** A television between two lamps, that go down when its film starts. */
export const LiveMood = onStage(FRAMINGS, Room);
