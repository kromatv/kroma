import { createContext } from 'react';
import { Color, Object3D } from 'three';
import type { Hand } from '../move/pose';

/** What a part needs to know of the body it is written in. */
interface Carrier {
  /** Puts something in a hand, which it then follows. The answer lets go of it. */
  hold: (thing: Object3D, by: Hand) => () => void;
  /** Where what it puts down stands. */
  ground: Object3D;
  /** The colour of its arms and its feet. */
  color: Color;
  /** How long the body has done what it does. */
  seconds: () => number;
}

export const BodyContext = createContext<Carrier>({
  hold: () => () => undefined,
  ground: new Object3D(),
  color: new Color(),
  seconds: () => 0,
});
