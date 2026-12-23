import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { PAGE_MASKS } from '#ui/lib/mask/gpu-masks';
import { StableMaskedView } from '#ui/lib/mask/stable-masked-view.component';
import { FadeIn } from './fade-ramps.component';
import { MASK_OPAQUE } from './ramp';

/** Whether a page frame can mask what scrolls inside it: see {@link GPU_MASKS}. */
export const FRAME_MASKS = PAGE_MASKS;

const ROOM = 24;
const FRAME: ViewStyle = { flex: 1, minHeight: 0, marginHorizontal: -ROOM };
const CONTENT: ViewStyle = { flex: 1, minHeight: 0, paddingHorizontal: ROOM };
const FILL: ViewStyle = { flex: 1, backgroundColor: MASK_OPAQUE };

/** A page frame that, while `active`, hides what scrolls above `inset` and fades it back in over the next 80 px: a real mask, so whatever is truly behind the page shows. A plain frame where it cannot mask. */
export function FrameMask({
  inset,
  active,
  children,
}: Readonly<{ inset: number; active: boolean; children: ReactNode }>): ReactNode {
  if (!FRAME_MASKS) {
    return children;
  }
  const mask = active ? (
    <View style={{ flex: 1 }}>
      <View style={{ height: inset }} />
      <FadeIn id="frame-mask" />
      <View style={FILL} />
    </View>
  ) : (
    <View style={FILL} />
  );
  return (
    <StableMaskedView style={FRAME} contentStyle={CONTENT} maskElement={mask}>
      {children}
    </StableMaskedView>
  );
}
