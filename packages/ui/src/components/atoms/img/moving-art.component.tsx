import { Img } from './img.component';
import type { CornerValue } from '#ui/core/tokens';
import { useFocusRingPart } from '#ui/lib/focus-ring/focus-ring-part';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';

interface MovingArtProps {
  /** An animated picture whose first frame is the still it is laid over. */
  src: string;
  radius?: CornerValue;
  /** Left out, it plays while the control it is in is pointed at or focused. */
  playing?: boolean;
}

/** Whether the control this is drawn in is pointed at, or holds a focus that shows. */
function useAttention(): boolean {
  const control = useFocusRingPart();
  return control !== null && (control.visible || control.hovered);
}

/** A picture that moves over the still one it is laid on, and leaves it alone
 *  when it cannot be read or the reader asked for less movement. */
export function MovingArt({ src, radius, playing }: Readonly<MovingArtProps>) {
  const attention = useAttention();
  const reduced = useReducedMotion();
  if (reduced || !(playing ?? attention)) {
    return null;
  }
  return <Img src={src} radius={radius} duration={0} noCrossFade fill />;
}
