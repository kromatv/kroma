import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { ease } from '#ui/lib/motion/ease';
import { GlideBox } from '#ui/lib/motion/glide-box.component';
import type { GlideBoxProps, GlideRect } from '#ui/lib/motion/glide-box-types';
import { sameRect } from '#ui/lib/motion/glide-rect';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { BARE } from '#ui/lib/surface/frost-coat-types';
import { useFrostCoat } from './frost.component';

const LIFTED = 1.22;
const LIFT_MS = 220;

interface FrostLensProps extends Omit<GlideBoxProps, 'children'> {
  /** A glass lens swells past the bar on its way to a new place, and for as
   *  long as a finger has it `held`. */
  swells?: boolean;
  held?: boolean;
}

function useTravelling(rect: GlideRect | null, durationMs: number): boolean {
  const [rested, setRested] = useState(rect);
  useEffect(() => {
    const landing = setTimeout(() => setRested(rect), durationMs);
    return () => clearTimeout(landing);
  }, [rect, durationMs]);
  return rested !== null && rect !== null && !sameRect(rested, rect);
}

interface SwellProps extends Pick<FrostLensProps, 'rect' | 'durationMs' | 'held'> {
  children: ReactNode;
}

function Swell({ rect, durationMs, held = false, children }: Readonly<SwellProps>) {
  const travelling = useTravelling(rect, durationMs);
  return (
    <GlideView
      scale={held || travelling ? LIFTED : 1}
      ms={LIFT_MS}
      easing={ease.spring}
      style={StyleSheet.absoluteFill}
    >
      {children}
    </GlideView>
  );
}

/** The lens a bar slides to the place it is on. Where the platform draws glass
 *  it is a second one over the bar's own, washed with the fill in `style`;
 *  elsewhere it is that fill. */
function FrostLens({ swells = false, held, style, ...travel }: Readonly<FrostLensProps>) {
  const coat = useFrostCoat(style, { kind: 'lens' });
  if (coat === BARE) {
    return <GlideBox {...travel} style={style} />;
  }
  const { rect, durationMs } = travel;
  return (
    <GlideBox {...travel} style={[style, coat.style]}>
      {swells ? (
        <Swell rect={rect} durationMs={durationMs} held={held}>
          {coat.layer}
        </Swell>
      ) : (
        coat.layer
      )}
    </GlideBox>
  );
}

export type { FrostLensProps };
export { FrostLens };
