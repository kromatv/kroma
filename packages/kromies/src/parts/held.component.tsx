import { createPortal } from '@react-three/fiber';
import { use, useCallback, useEffect, useMemo } from 'react';
import type { Group } from 'three';
import balloon from '../assets/balloon.glb?url';
import camera from '../assets/camera.glb?url';
import clapper from '../assets/clapper.glb?url';
import coconut from '../assets/coconut.glb?url';
import cupcake from '../assets/cupcake.glb?url';
import gamepad from '../assets/gamepad.glb?url';
import heart from '../assets/heart.glb?url';
import iceCream from '../assets/ice-cream.glb?url';
import laptop from '../assets/laptop.glb?url';
import magnifyingGlass from '../assets/magnifying-glass.glb?url';
import microphone from '../assets/microphone.glb?url';
import mug from '../assets/mug.glb?url';
import phone from '../assets/phone.glb?url';
import pizza from '../assets/pizza.glb?url';
import popcorn from '../assets/popcorn.glb?url';
import remote from '../assets/remote.glb?url';
import tablet from '../assets/tablet.glb?url';
import trophy from '../assets/trophy.glb?url';
import wand from '../assets/wand.glb?url';
import type { Hand } from '../move/pose';
import { Shadow } from '../skin/shadow';
import { BodyContext } from './body.context';
import { Model, type ModelProps } from './model.component';

const BESIDE = [0.59, 0, 0.12] as const;

interface HeldProps extends Pick<ModelProps, 'src' | 'at' | 'turn'> {
  /** Defaults to the left one. `at` is from there, or from the middle of the two. */
  by?: Hand;
}

function Held({ by = 'left', ...model }: Readonly<HeldProps>) {
  const { hold } = use(BodyContext);
  const inHand = useCallback(
    (thing: Group | null) => (thing ? hold(thing, by) : undefined),
    [hold, by],
  );
  return (
    <group ref={inHand}>
      <Model {...model} on="hand" />
    </group>
  );
}

export const Balloon = () => <Held src={balloon} at={[0, 0.03, 0.02]} />;
export const Camera = () => <Held src={camera} by="both" at={[0, 0.01, 0.02]} />;
/** The clapperboard of a film. */
export const Clapper = () => <Held src={clapper} at={[-0.011, -0.013, 0.059]} />;
/** A coconut with a straw. */
export const Coconut = () => <Held src={coconut} at={[0.03, 0.06, 0.04]} />;
/** With one candle. */
export const Cupcake = () => <Held src={cupcake} at={[0, 0.085, 0.02]} />;
export const Gamepad = () => (
  <Held src={gamepad} by="both" at={[0, 0.01, 0.03]} turn={[-24, 0, 0]} />
);
export const Heart = () => <Held src={heart} by="both" at={[0, 0, 0.03]} />;
/** Three scoops. */
export const IceCream = () => <Held src={iceCream} at={[0, 0.07, 0.03]} turn={[0, 0, 6]} />;
export const MagnifyingGlass = () => (
  <Held src={magnifyingGlass} at={[-0.083, 0.069, 0.06]} turn={[0, 0, -50]} />
);
export const Microphone = () => (
  <Held src={microphone} by="right" at={[-0.012, 0, 0.035]} turn={[26, 0, 14]} />
);
/** Cocoa with marshmallows. */
export const Mug = () => <Held src={mug} by="both" at={[0, 0.02, 0.02]} />;
export const Phone = () => <Held src={phone} at={[-0.001, 0.017, 0.059]} />;
export const Pizza = () => <Held src={pizza} at={[0, 0.09, 0.03]} />;
export const Popcorn = () => <Held src={popcorn} at={[-0.061, -0.125, 0.099]} />;
/** The remote of a television. */
export const Remote = () => <Held src={remote} at={[0.004, 0.017, 0.044]} />;
export const Tablet = () => <Held src={tablet} at={[0.054, 0.017, 0.074]} />;
/** A star of gold. */
export const Trophy = () => <Held src={trophy} at={[0, 0.135, 0.02]} />;
export const Wand = () => <Held src={wand} at={[0.01, 0.06, 0.03]} turn={[0, 0, 14]} />;

/** A laptop that plays a film. It stands on the ground beside the Kromie, and stays there. */
export function Laptop() {
  const { ground } = use(BodyContext);
  const shadow = useMemo(() => new Shadow(0.32, 0.24), []);
  useEffect(() => () => shadow.material.dispose(), [shadow]);
  return createPortal(
    <>
      <primitive object={shadow} position-x={BESIDE[0]} position-z={BESIDE[2]} />
      <Model src={laptop} at={BESIDE} on="ground" />
    </>,
    ground,
  );
}
