import { Animated } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';

const INSET = 28;
const SHORTEST = 24;
const LONGEST_SHARE = 0.3;

interface ScrollThumbProps {
  offset: Animated.Value;
  viewport: number;
  content: number;
  lit: boolean;
}

/** How far down an area a remote has scrolled, where no pointer means no
 * scrollbar: a short mark on a faint line. It lights up while the remote is on
 * the area. */
function ScrollThumb({ offset, viewport, content, lit }: Readonly<ScrollThumbProps>) {
  const track = viewport - 2 * INSET;
  const share = Math.min(LONGEST_SHARE, viewport / content);
  const height = Math.max(SHORTEST, track * share);
  const translateY = offset.interpolate({
    inputRange: [0, content - viewport],
    outputRange: [0, track - height],
    extrapolate: 'clamp',
  });
  return (
    <Box style={s.track}>
      <Animated.View
        style={[s.thumb, lit ? s.lit : null, { height, transform: [{ translateY }] }]}
      />
    </Box>
  );
}

const s = styles({
  track: {
    absolute: true,
    top: INSET,
    bottom: INSET,
    end: 14,
    w: 4,
    radius: 'pill',
    bg: 'tint/10',
    pointerEvents: 'none',
  },
  thumb: { w: 4, radius: 'pill', bg: 'tint/38' },
  lit: { bg: 'tint/90' },
});

export type { ScrollThumbProps };
export { ScrollThumb };
