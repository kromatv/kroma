import { Animated } from 'react-native';
import { styles } from '#ui/core';

const INSET = 16;
const SHORTEST = 32;

interface ScrollThumbProps {
  offset: Animated.Value;
  viewport: number;
  content: number;
}

/** How far down an area a remote has scrolled, where no pointer means no scrollbar. */
function ScrollThumb({ offset, viewport, content }: Readonly<ScrollThumbProps>) {
  const track = viewport - 2 * INSET;
  const height = Math.max(SHORTEST, (track * viewport) / content);
  const translateY = offset.interpolate({
    inputRange: [0, content - viewport],
    outputRange: [0, track - height],
    extrapolate: 'clamp',
  });
  return <Animated.View style={[s.thumb, { height, transform: [{ translateY }] }]} />;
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
});

export { ScrollThumb };
