import { Animated } from 'react-native';
import { styles } from '#ui/core';

const INSET = 16;
const SHORTEST = 32;

interface ScrollThumbProps {
  offset: Animated.Value;
  viewport: number;
  content: number;
  lit: boolean;
}

/** How far down an area a remote has scrolled, where no pointer means no
 * scrollbar. It lights up while the remote is on the area. */
function ScrollThumb({ offset, viewport, content, lit }: Readonly<ScrollThumbProps>) {
  const track = viewport - 2 * INSET;
  const height = Math.max(SHORTEST, (track * viewport) / content);
  const translateY = offset.interpolate({
    inputRange: [0, content - viewport],
    outputRange: [0, track - height],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View style={[s.thumb, lit ? s.lit : null, { height, transform: [{ translateY }] }]} />
  );
}

const s = styles({
  thumb: {
    absolute: true,
    top: INSET,
    end: 10,
    w: 6,
    radius: 'pill',
    bg: 'tint/30',
    pointerEvents: 'none',
  },
  lit: { bg: 'tint/90' },
});

export type { ScrollThumbProps };
export { ScrollThumb };
