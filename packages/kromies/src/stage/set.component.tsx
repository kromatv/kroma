import { type ReactNode, useMemo } from 'react';
import { LOOK, LookContext } from '../skin/look.context';
import { PlaceContext } from './place.context';

export interface SetProps {
  /** Hairs on each. Defaults to 60,000, for a Kromie as large as a hand. A small one needs
   *  fewer. */
  hairs?: number;
  /** How strong the two lamps behind each of them are. Defaults to 1, for a dark stage. */
  lamps?: number;
  /** The <Kromie.Root>s, each inside the group that puts it in its place. */
  children: ReactNode;
}

/** Lets Kromies stand in a canvas of your own, among other things. It brings no light. */
export function KromieSet({
  hairs = LOOK.hairs,
  lamps = LOOK.lamps,
  children,
}: Readonly<SetProps>) {
  const look = useMemo(() => ({ hairs, lamps }), [hairs, lamps]);
  return (
    <LookContext value={look}>
      <PlaceContext value={0}>{children}</PlaceContext>
    </LookContext>
  );
}
