import { Kromie, type Mood } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, useMemo } from 'react';
import type { Color, ShaderMaterial } from 'three';
import type { SceneFilm } from '#site/components/scene/film-scene.component';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { onStage } from '#site/components/scene/on-stage';
import { useStart } from '#site/components/scene/use-start.hook';
import { Air } from '#site/components/things/air.component';
import { Arc } from '#site/components/things/arc.component';
import { Television } from '#site/components/things/television.component';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { useReelLight } from '#site/components/things/use-reel-light.hook';
import { kromieBefore } from '#site/lib/devices/before';
import { TV } from '#site/lib/devices/plan';
import { type Shape, shapeOf } from '#site/lib/scene/stage-view';
import { APART, FRAMINGS, HOMES, TELEVISION } from '#site/lib/together/plan';

/** What everyone feels at a film of the reel, at the same moment. */
const MOODS: Partial<Record<string, Mood>> = {
  spring: 'wow',
  'sprite-fright': 'laugh',
  'wing-it': 'laugh',
  charge: 'wow',
};

const WHO: readonly ((mood: Mood) => ReactNode)[] = [
  (mood) => (
    <Kromie.Root key="coco" who="coco" mood={mood} move="sit">
      <Kromie.Popcorn />
    </Kromie.Root>
  ),
  (mood) => (
    <Kromie.Root key="indi" who="indi" mood={mood} move="sit">
      <Kromie.Cap />
    </Kromie.Root>
  ),
];

/** Metres from the middle of its television to a Kromie. */
const SITS = { wide: 0.52, tall: 0.3 } as const;

interface HomeProps {
  home: (typeof HOMES)[number];
  shape: Shape;
  picture: ShaderMaterial;
  /** The mean colour of the film. Asked at every frame. */
  light: () => Color;
  children: ReactNode;
}

/** A television in its own light, and who sits before it. */
function Home({ home: { side, color }, shape, picture, light, children }: Readonly<HomeProps>) {
  const size = TELEVISION[shape];
  const before = useMemo(
    () => [kromieBefore({ right: side * SITS[shape], near: 1.02, size })],
    [side, shape, size],
  );
  return (
    <group position-x={side * APART[shape]}>
      <Air color={color} at={[side * 0.7, 0.9, -0.9]} wide={4.2} strength={0.42} />
      <pointLight color={color} intensity={3} position={[side * 1.1, 1.3, 0.4]} distance={3} />
      <pointLight color="#fff0e0" intensity={9} position={[side * 0.3, 1.5, 2.4]} distance={2.8} />
      <group position-z={-0.3} rotation-y={-0.16 * side} scale={size}>
        <Television picture={picture} light={light} before={before} />
      </group>
      <group position={[side * SITS[shape], 0, 0.72]} rotation-y={-0.34 * side}>
        <Kromie.Set hairs={30_000} lamps={0.6}>
          {children}
        </Kromie.Set>
      </group>
    </group>
  );
}

function Homes({ film, scene, begin }: Readonly<Pick<SceneFilm, 'film' | 'scene' | 'begin'>>) {
  const shape: Shape = shapeOf(useThree(({ size }) => size.width / size.height));
  const picture = usePlayer(useShot(film), TV);
  const light = useReelLight(film);
  const apart = APART[shape];
  const high = 1.6 * TELEVISION[shape];
  useStart(begin);
  useFrame(() => {
    picture.play({ done: 0.25 + ((film.currentTime / 60) % 0.6) });
  });
  return (
    <>
      <MirrorFloor wide={13} deep={8} />
      {HOMES.map((home, index) => (
        <Home key={home.who} home={home} shape={shape} picture={picture} light={light}>
          {WHO[index]?.(MOODS[scene.id] ?? 'joy')}
        </Home>
      ))}
      <Arc
        key={shape}
        from={[-apart, high, -0.3]}
        over={[0, high + 1.25, -0.3]}
        to={[apart, high, -0.3]}
        colors={WHEEL_COLORS}
      />
    </>
  );
}

/** Two homes, one film at the same second in both, and the thread between them. */
export const LiveTogether = onStage(FRAMINGS, Homes);
