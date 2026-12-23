import clapper from '../assets/clapper.glb?url';
import laptop from '../assets/laptop.glb?url';
import phone from '../assets/phone.glb?url';
import popcorn from '../assets/popcorn.glb?url';
import remote from '../assets/remote.glb?url';
import tablet from '../assets/tablet.glb?url';
import { useHold } from './hold.context';
import { Model, type ModelProps } from './model.component';

function Held(props: Readonly<ModelProps>) {
  useHold();
  return <Model {...props} />;
}

/** The clapperboard of a film. */
export const Clapper = () => <Held src={clapper} at={[0.335, 0.27, 0.15]} />;
/** A laptop that plays a film, open on the floor beside it. */
export const Laptop = () => <Held src={laptop} at={[0.455, 0, 0.115]} />;
export const Phone = () => <Held src={phone} at={[0.345, 0.3, 0.15]} />;
export const Popcorn = () => <Held src={popcorn} at={[0.275, 0.062, 0.19]} />;
/** The remote of a television. */
export const Remote = () => <Held src={remote} at={[0.35, 0.3, 0.135]} />;
export const Tablet = () => <Held src={tablet} at={[0.4, 0.3, 0.165]} />;
