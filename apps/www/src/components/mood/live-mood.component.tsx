import { Kromie } from '@kromatv/kromies';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { DirectionalLight } from 'three';
import type { SceneFilm } from '#site/components/scene/film-scene.component';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { onStage } from '#site/components/scene/on-stage';
import { useStart } from '#site/components/scene/use-start.hook';
import { FloorLamp } from '#site/components/things/floor-lamp.component';
import { Television } from '#site/components/things/television.component';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { useReelLight } from '#site/components/things/use-reel-light.hook';
import { TV } from '#site/lib/devices/plan';
import { kromieBefore } from '#site/lib/devices/before';
import { FRAMINGS, LAMP, Lamps } from '#site/lib/mood/room';
import { shapeOf } from '#site/lib/scene/stage-view';

const WARM = '#ffb56b';

/** How long the room is seen in the light of its lamps, in milliseconds. */
const FILM_STARTS_AFTER = 1800;

export type LiveMoodProps = Pick<SceneFilm, 'film' | 'begin' | 'isPlaying'>;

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

/** The television, whose bar goes away once the film plays. */
function Film({
  film,
  isPlaying,
  side,
}: Readonly<Omit<LiveMoodProps, 'begin'> & { side: number }>) {
  const picture = usePlayer(useShot(film), TV);
  const light = useReelLight(film);
  const before = useMemo(
    () => [
      kromieBefore({ right: 0.32 - side, near: 1.05 }),
      kromieBefore({ right: side - 0.36, near: 1 }),
    ],
    [side],
  );
  const bar = useRef(1);
  useFrame((_, seconds) => {
    bar.current = isPlaying ? Math.max(0, bar.current - seconds) : 1;
    picture.play({ done: 0.3 + ((film.currentTime / 60) % 0.6), bar: bar.current });
  });
  return (
    <group position-z={-0.3}>
      <Television picture={picture} light={light} before={before} />
    </group>
  );
}

function Room({ film, isPlaying, begin }: Readonly<LiveMoodProps>) {
  const side = LAMP[shapeOf(useThree(({ size }) => size.width / size.height))];
  const lamps = useMemo(() => new Lamps(), []);
  useStart(begin, FILM_STARTS_AFTER);
  useFrame((_, seconds) => lamps.follow({ isPlaying, seconds }));
  return (
    <>
      <MirrorFloor wide={12} deep={8} />
      <Film film={film} isPlaying={isPlaying} side={side} />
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
