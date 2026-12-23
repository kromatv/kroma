import { createContext, use, useEffect } from 'react';
import { Color, Object3D } from 'three';

/** What a part needs to know of the body it is written in. */
interface Carrier {
  /** Tells the body that its left arm carries something. The answer lets go of it. */
  hold: () => () => void;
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

/** Keeps the left arm up for as long as the caller is drawn. */
export function useHold(): void {
  const { hold } = use(BodyContext);
  useEffect(() => hold(), [hold]);
}
