import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { absoluteFill } from '#ui/core/tokens';
import { NAVIGATED } from '../press/control-platform';
import { ease } from './ease';
import type { GlideBoxProps, GlideRect } from './glide-box-types';
import { sameRect } from './glide-rect';

const DAMPING_RATIO = 0.85;
const RESPONSE_PER_MS = 1.1 / 1000;

interface Motion {
  x: Animated.Value;
  y: Animated.Value;
  width: Animated.Value;
  height: Animated.Value;
  shown: Animated.Value;
}

interface Step {
  from: GlideRect;
  to: GlideRect;
}

interface Pace {
  durationMs: number;
  slideX: boolean;
}

const sDefinition = StyleSheet.create({
  track: { ...absoluteFill, pointerEvents: 'none' },
  origin: { left: 0, top: 0 },
});

function createMotion(): Motion {
  return {
    x: new Animated.Value(0),
    y: new Animated.Value(0),
    width: new Animated.Value(0),
    height: new Animated.Value(0),
    shown: new Animated.Value(0),
  };
}

function springOf(durationMs: number) {
  const omega = (2 * Math.PI) / (durationMs * RESPONSE_PER_MS);
  return { stiffness: omega * omega, damping: 2 * DAMPING_RATIO * omega, mass: 1 };
}

const slide = (value: Animated.Value, toValue: number, durationMs: number) =>
  Animated.spring(value, { toValue, ...springOf(durationMs), useNativeDriver: true });

const grow = (value: Animated.Value, toValue: number, durationMs: number) =>
  Animated.spring(value, { toValue, ...springOf(durationMs), useNativeDriver: false });

function place(motion: Motion, rect: GlideRect) {
  motion.x.setValue(rect.x);
  motion.y.setValue(rect.y);
  motion.width.setValue(rect.width);
  motion.height.setValue(rect.height);
  motion.shown.setValue(1);
}

function travel(motion: Motion, { from, to }: Step, { durationMs, slideX }: Pace) {
  const moves = [slide(motion.x, to.x, durationMs)];
  if (to.width !== from.width) {
    moves.push(grow(motion.width, to.width, durationMs));
  }
  if (slideX) {
    motion.y.setValue(to.y);
    motion.height.setValue(to.height);
  } else {
    moves.push(slide(motion.y, to.y, durationMs));
  }
  if (!slideX && to.height !== from.height) {
    moves.push(grow(motion.height, to.height, durationMs));
  }
  return moves;
}

function useTravel(motion: Motion, to: GlideRect | null, pace: Pace) {
  const at = useRef<GlideRect | null>(null);
  const go = useEffectEvent((from: GlideRect, next: GlideRect) => {
    Animated.parallel(travel(motion, { from, to: next }, pace)).start();
  });
  useEffect(() => {
    const from = at.current;
    if (to === null || sameRect(from, to)) {
      return;
    }
    at.current = to;
    if (from === null) {
      place(motion, to);
      return;
    }
    go(from, to);
  }, [motion, to]);
}

function useFade(
  motion: Motion,
  { visible, durationMs }: { visible: boolean; durationMs: number },
) {
  const was = useRef(visible);
  const fade = useEffectEvent((toValue: number) => {
    const config = { toValue, duration: durationMs, easing: ease.out.native };
    Animated.timing(motion.shown, { ...config, useNativeDriver: true }).start();
  });
  useEffect(() => {
    if (was.current === visible) {
      return;
    }
    was.current = visible;
    fade(visible ? 1 : 0);
  }, [visible]);
}

function useLastRect(rect: GlideRect | null) {
  const [last, setLast] = useState<GlideRect | null>(null);
  if (rect && !sameRect(rect, last)) {
    setLast(rect);
  }
  return last;
}

function TravellingBox({
  rect,
  durationMs,
  slideX = false,
  style,
  children,
}: Readonly<GlideBoxProps>) {
  const [motion] = useState(createMotion);
  const last = useLastRect(rect);
  useTravel(motion, last, { durationMs, slideX });
  useFade(motion, { visible: rect !== null, durationMs });

  if (!last) {
    return null;
  }
  const { x, y, width, height, shown } = motion;
  return (
    <Animated.View
      style={[
        sDefinition.track,
        { opacity: shown, transform: [{ translateX: x }, { translateY: y }] },
      ]}
    >
      <Animated.View style={[style, sDefinition.origin, { width, height }]}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

function JumpingBox({ rect, style, children }: Readonly<GlideBoxProps>) {
  if (!rect) {
    return null;
  }
  const box = { left: rect.x, top: rect.y, width: rect.width, height: rect.height };
  return <View style={[style, box]}>{children}</View>;
}

/** A box that travels to each rect it is given and fades out on null. It
 *  slides on the compositor, on a spring that keeps a long travel from landing
 *  past its target, and only a change of size is laid out frame by frame. On a
 *  native television, where each frame of a layout prop is a commit, it jumps
 *  instead. */
export const GlideBox = NAVIGATED ? JumpingBox : TravellingBox;
