import { createPortal } from '@react-three/fiber';
import { use, useEffect, useMemo } from 'react';
import clapper from '../assets/clapper.glb?url';
import laptop from '../assets/laptop.glb?url';
import phone from '../assets/phone.glb?url';
import popcorn from '../assets/popcorn.glb?url';
import remote from '../assets/remote.glb?url';
import tablet from '../assets/tablet.glb?url';
import { Shadow } from '../skin/shadow';
import { BodyContext, useHold } from './body.context';
import { Model, type ModelProps } from './model.component';

const BESIDE = [0.59, 0, 0.12] as const;

function Held(props: Readonly<ModelProps>) {
  useHold();
  return <Model {...props} />;
}

/** The clapperboard of a film. */
export const Clapper = () => <Held src={clapper} at={[0.335, 0.27, 0.15]} />;
export const Phone = () => <Held src={phone} at={[0.345, 0.3, 0.15]} />;
export const Popcorn = () => <Held src={popcorn} at={[0.285, 0.115, 0.19]} />;
/** The remote of a television. */
export const Remote = () => <Held src={remote} at={[0.35, 0.3, 0.135]} />;
export const Tablet = () => <Held src={tablet} at={[0.4, 0.3, 0.165]} />;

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
