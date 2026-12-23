import type { ReactNode } from 'react';
import { THICK } from '../skin/layers';
import { ThicknessContext } from '../skin/thickness.context';
import { PlaceContext } from './place.context';

export interface SetProps {
  /** Layers of fur. Defaults to 20, for a Kromie as large as a hand. A small one needs fewer. */
  layers?: number;
  /** The <Kromie.Root>s, each inside the group that puts it in its place. */
  children: ReactNode;
}

/** Lets Kromies stand in a canvas of your own, among other things. It brings no light. */
export function KromieSet({ layers = THICK, children }: Readonly<SetProps>) {
  return (
    <ThicknessContext value={layers}>
      <PlaceContext value={0}>{children}</PlaceContext>
    </ThicknessContext>
  );
}
