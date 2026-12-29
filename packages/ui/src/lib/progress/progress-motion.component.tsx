// The JS driver: neither a percentage inset nor the path of an arc is a native-driver property.

import { useEffect, useRef, useState } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { motion } from '#ui/core/tokens';
import { ease } from '#ui/lib/motion/ease';
import { arcPath } from '#ui/lib/progress/arc-path';
import type { RingGeometry } from '#ui/lib/progress/ring';
import { Path } from '#ui/lib/host/svg.component';

export interface ProgressArcProps extends RingGeometry {
  eased: boolean;
}

export interface ProgressFillProps {
  value: number;
  style: StyleProp<ViewStyle>;
}

function useSettling(to: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(to));
  const target = useRef(to);

  useEffect(() => {
    // The first render is at the value: a grid of half-watched tiles must not animate two dozen
    // bars.
    if (target.current === to) {
      return undefined;
    }
    target.current = to;
    const anim = Animated.timing(value, {
      toValue: to,
      duration: motion.duration.base,
      easing: ease.out.native,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [to, value]);

  return value;
}

/** The number `value` holds, drawn again at each step of an animation of it. */
function useHeldNumber(value: Animated.Value, from: number): number {
  const [held, setHeld] = useState(from);
  useEffect(() => {
    const id = value.addListener((step) => setHeld(step.value));
    return () => value.removeListener(id);
  }, [value]);
  return held;
}

const shareOf = ({ circumference, dashOffset }: Readonly<RingGeometry>) =>
  1 - dashOffset / circumference;

/** The arc of a <ProgressRing>, easing to a new length when the value changes
 *  unless `eased` is off. */
export function ProgressArc({ eased, ...arc }: Readonly<ProgressArcProps>) {
  return eased ? <SettlingArc {...arc} /> : <Arc arc={arc} share={shareOf(arc)} />;
}

function SettlingArc(arc: Readonly<RingGeometry>) {
  const share = shareOf(arc);
  return <Arc arc={arc} share={useHeldNumber(useSettling(share), share)} />;
}

function Arc({ arc, share }: Readonly<{ arc: RingGeometry; share: number }>) {
  return (
    <Path
      d={arcPath(arc, share)}
      fill="none"
      stroke={arc.fill}
      strokeWidth={arc.thickness}
      strokeLinecap="round"
    />
  );
}

/** The fill of a <Progress> track, easing to `value` (0..1). `style` paints it
 *  and pins it to the track's start edge; the trailing inset is this component's. */
export function ProgressFill({ value, style }: Readonly<ProgressFillProps>) {
  const eased = useSettling(value);
  const trailing = eased.interpolate({ inputRange: [0, 1], outputRange: ['100%', '0%'] });

  return <Animated.View style={[style, { end: trailing }]} />;
}
