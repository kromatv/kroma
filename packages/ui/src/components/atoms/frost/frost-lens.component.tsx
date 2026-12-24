import { StyleSheet } from 'react-native';
import { ease } from '#ui/lib/motion/ease';
import { GlideBox } from '#ui/lib/motion/glide-box.component';
import type { GlideBoxProps } from '#ui/lib/motion/glide-box-types';
import { GlideView } from '#ui/lib/motion/glide-view.component';
import { BARE } from '#ui/lib/surface/frost-coat-types';
import { useFrostCoat } from './frost.component';

const LIFTED = 1.22;
const LIFT_MS = 220;

interface FrostLensProps extends Omit<GlideBoxProps, 'children'> {
  /** Held by a finger: a glass lens swells past the bar until it is let go. */
  lifted?: boolean;
}

/** The lens a bar slides to the place it is on. Where the platform draws glass
 *  it is a second one over the bar's own, washed with the fill in `style`;
 *  elsewhere it is that fill. */
function FrostLens({ lifted = false, style, ...travel }: Readonly<FrostLensProps>) {
  const coat = useFrostCoat(style, { kind: 'lens' });
  if (coat === BARE) {
    return <GlideBox {...travel} style={style} />;
  }
  return (
    <GlideBox {...travel} style={[style, coat.style]}>
      <GlideView
        scale={lifted ? LIFTED : 1}
        ms={LIFT_MS}
        easing={ease.spring}
        style={StyleSheet.absoluteFill}
      >
        {coat.layer}
      </GlideView>
    </GlideBox>
  );
}

export type { FrostLensProps };
export { FrostLens };
