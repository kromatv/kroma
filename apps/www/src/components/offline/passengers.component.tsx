import { Kromie, type KromieName, type Mood, type MoveName } from '@kromatv/kromies';
import type { ReactNode } from 'react';
import { placeOf, TURN } from '#site/lib/offline/seats';

/** Back in its seat, with its ring against the backrest. */
const BACK = -0.06;
const TALL = 1.12;

interface PassengerProps {
  /** From the front to the back. */
  row: number;
  seat: 0 | 1;
  who: KromieName;
  mood: Mood;
  move: MoveName;
  /** What it wears. */
  children?: ReactNode;
}

function Passenger({ row, seat, children, ...kromie }: Readonly<PassengerProps>) {
  return (
    <group position={placeOf({ row, seat, ahead: BACK })} rotation-y={TURN} scale={TALL}>
      <Kromie.Root {...kromie}>{children}</Kromie.Root>
    </group>
  );
}

/** The one with the film. */
export function Traveller() {
  return (
    <Passenger row={0} seat={0} who="azu" mood="joy" move="groove">
      <Kromie.Headphones />
    </Passenger>
  );
}

/** Who else is on board: one waves, one looks out, one sleeps, one is in love with the view and
 *  one laughs at something. */
export function Passengers() {
  return (
    <>
      <Passenger row={1} seat={0} who="coco" mood="wink" move="hail">
        <Kromie.Cap />
      </Passenger>
      <Passenger row={1} seat={1} who="kiwi" mood="wow" move="marvel">
        <Kromie.Leaf />
      </Passenger>
      <Passenger row={2} seat={0} who="indi" mood="sleepy" move="nap">
        <Kromie.Beanie />
      </Passenger>
      <Passenger row={2} seat={1} who="vio" mood="love" move="lounge">
        <Kromie.Bow />
      </Passenger>
      <Passenger row={3} seat={1} who="pop" mood="laugh" move="groove" />
    </>
  );
}
