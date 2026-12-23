import { Kromie } from '@kromatv/kromies';
import { useThree } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { Poster } from '#site/components/profiles/poster.component';
import { Podium } from '#site/components/scene/podium.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { FRAMINGS, PEOPLE, type Person, placesIn, STEP } from '#site/lib/profiles/plan';
import { shapeOf } from '#site/lib/scene/stage-view';

const ABOVE = 1.44;

const FIGURES: readonly ReactNode[] = [
  <Kromie.Root key="coco" who="coco" mood="joy" move="wave">
    <Kromie.Halo />
    <Kromie.CinemaGlasses />
  </Kromie.Root>,
  <Kromie.Root key="pop" who="pop" mood="joy">
    <Kromie.Halo />
    <Kromie.Popcorn />
  </Kromie.Root>,
  <Kromie.Root key="azu" who="azu" mood="joy" move="cheer">
    <Kromie.Halo />
    <Kromie.Beanie />
  </Kromie.Root>,
  <Kromie.Root key="vio" who="vio" mood="happy" move="dance">
    <Kromie.Halo />
    <Kromie.Headphones />
  </Kromie.Root>,
];

function Profile({ person, children }: Readonly<{ person: Person; children: ReactNode }>) {
  return (
    <>
      <Podium {...STEP} color={person.color} />
      {children}
    </>
  );
}

function Everyone() {
  const shape = shapeOf(useThree(({ size }) => size.width / size.height));
  const places = placesIn(shape);
  return PEOPLE.map((person, index) => (
    <group key={person.who} position={places[index]}>
      <Profile person={person}>{FIGURES[index]}</Profile>
      {shape === 'wide' ? (
        <group position={[0.03, ABOVE, -0.05]}>
          <Poster of={person.poster} phase={1.7 * index} />
        </group>
      ) : null}
    </group>
  ));
}

/** Four Kromies, each on a step of their own with their own film. */
export function LiveProfiles() {
  return (
    <StageCanvas framings={FRAMINGS} lights={<Kromie.Lights />}>
      <Kromie.Set>
        <Everyone />
      </Kromie.Set>
    </StageCanvas>
  );
}
