import { Kromie, type Mood } from '@kromatv/kromies';
import type { ReactNode } from 'react';
import { MathUtils } from 'three';
import { BENCH, OUTSIDE, type Seat, SEATS } from '#site/lib/house/plan';
import type { Shape } from '#site/lib/house/view';

interface SeatedProps {
  seat: Seat;
  mood: Mood;
  children: ReactNode;
}

function Seated({ seat, mood, children }: Readonly<SeatedProps>) {
  return (
    <group position={seat.at} rotation-y={MathUtils.degToRad(seat.turn)} scale={seat.size}>
      <Kromie.Root who={seat.who} mood={mood} move="sit">
        {children}
      </Kromie.Root>
    </group>
  );
}

/** Six Kromies, each before a screen of the house or the one outside. */
export function Family({ shape }: Readonly<{ shape: Shape }>) {
  return (
    <Kromie.Set hairs={12_000} lamps={0.4}>
      <Seated seat={SEATS.sofaLeft} mood="happy">
        <Kromie.CinemaGlasses />
      </Seated>
      <Seated seat={SEATS.sofa} mood="laugh">
        <Kromie.Popcorn />
      </Seated>
      <Seated seat={SEATS.sofaRight} mood="joy">
        <Kromie.Beanie />
      </Seated>
      <Seated seat={SEATS.childsBed} mood="wow">
        <Kromie.Cap />
        <Kromie.Tablet />
      </Seated>
      <Seated seat={SEATS.bed} mood="calm">
        <Kromie.Headphones />
        <Kromie.Laptop />
      </Seated>
      <group position={BENCH[shape]}>
        <Seated seat={OUTSIDE} mood="happy">
          <Kromie.Glasses />
          <Kromie.Phone />
        </Seated>
      </group>
    </Kromie.Set>
  );
}
