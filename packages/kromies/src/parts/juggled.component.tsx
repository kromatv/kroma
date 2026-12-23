import { createPortal, useFrame } from '@react-three/fiber';
import { Children, type ReactNode, use, useRef } from 'react';
import type { Group } from 'three';
import { type Place, type Tossed, toss } from '../move/toss';
import { BodyContext } from './body.context';

/** Radians, for one that is at the side. */
const LEAN = 0.13;
const SIDE = 0.4;

const OUT_OF_SIGHT: Place = [0, 2.6, -0.4];

export interface JuggledProps {
  /** Where a thing waits for its turn when there are more than three, in metres from the feet.
   *  Defaults to far above, out of the picture. */
  waits?: (item: number, seconds: number) => Place;
  /** Told which ones are juggled each time that changes, by their place among the children. */
  onTurn?: (juggled: readonly number[]) => void;
  /** The things, about 20 cm wide, each round its own middle. */
  children: ReactNode;
}

function put(group: Group | null, { at, turn }: Tossed): void {
  if (group) {
    group.position.set(...at);
    group.rotation.set(0, 2 * Math.PI * turn, -LEAN * Math.max(-1, Math.min(1, at[0] / SIDE)));
  }
}

function waitAbove(): Place {
  return OUT_OF_SIGHT;
}

/** Tells `onTurn` who is juggled, once each time that changes. */
function useTold(onTurn: JuggledProps['onTurn']) {
  const told = useRef('');
  return (places: readonly Tossed[]) => {
    const juggled = places.flatMap((place, item) => (place.juggled ? [item] : []));
    if (juggled.join() !== told.current) {
      told.current = juggled.join();
      onTurn?.(juggled);
    }
  };
}

/** What a Kromie with the move `juggle` throws from hand to hand. */
export function Juggled({ waits = waitAbove, onTurn, children }: Readonly<JuggledProps>) {
  const { ground, seconds } = use(BodyContext);
  const things = Children.toArray(children);
  const groups = useRef<(Group | null)[]>([]);
  const tell = useTold(onTurn);

  useFrame(() => {
    const now = seconds();
    const places = things.map((_, item) =>
      toss({ item, count: things.length, waits: waits(item, now) }, now),
    );
    places.forEach((place, item) => put(groups.current[item] ?? null, place));
    tell(places);
  });

  return createPortal(
    things.map((thing, item) => (
      <group
        // oxlint-disable-next-line react/no-array-index-key -- the place of a thing is what it is
        key={item}
        ref={(group) => {
          groups.current[item] = group;
        }}
      >
        {thing}
      </group>
    )),
    ground,
  );
}
