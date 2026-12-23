import { Animated, View, type ViewStyle } from 'react-native';
import { colors } from '#ui/core/tokens';
import { FadeIn, FadeOut } from './fade-ramps.component';
import type { MaskFrame } from './mask-frame.hook';
import { MASK_OPAQUE, RAMP } from './ramp';

const COVER_CLIP: ViewStyle = {
  position: 'absolute',
  top: 0,
  end: 0,
  bottom: 0,
  start: 0,
  overflow: 'hidden',
  zIndex: 10,
};

interface RampProps {
  inset: number;
  offset: Animated.Value;
  frame: MaskFrame | null;
}

/** The ground colour over the top of a content, holding still while the content scrolls
 * under it: nothing until the content is measured. */
function ScrollCover({ inset, offset, frame }: Readonly<RampProps>) {
  if (!frame) {
    return null;
  }
  return (
    <View style={COVER_CLIP} pointerEvents="none">
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          start: 0,
          end: 0,
          height: inset + RAMP,
          transform: [{ translateY: Animated.add(offset, -frame.top) }],
        }}
      >
        <FadeOut id="scroll-cover" inset={inset} color={colors.bg} />
      </Animated.View>
    </View>
  );
}

/** The mask itself, holding still while the content scrolls under it: the whole content
 * shows until it is measured. */
function ScrollFade({ inset, offset, frame }: Readonly<RampProps>) {
  if (!frame) {
    return <View style={{ flex: 1, backgroundColor: MASK_OPAQUE }} />;
  }
  const height = frame.height + Math.max(0, frame.top - inset);
  return (
    <Animated.View style={{ transform: [{ translateY: Animated.add(offset, inset - frame.top) }] }}>
      <FadeIn id="scroll-mask" />
      <View style={{ height, backgroundColor: MASK_OPAQUE }} />
    </Animated.View>
  );
}

export { ScrollCover, ScrollFade };
