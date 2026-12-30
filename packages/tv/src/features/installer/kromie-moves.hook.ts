import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import type { Mood } from './types';

const HOP_HEIGHT = 46;
const HOP_MS = 230;
const HOPS = [1, 0.62, 0.3];
const BREATH_MS = 1500;
const HURRY_MS = 260;

type Leg = Pick<Animated.TimingAnimationConfig, 'duration' | 'easing'> & { toValue: number };

const leg = (value: Animated.Value, to: Leg) =>
  Animated.timing(value, { ...to, useNativeDriver: true });

const soft = Easing.inOut(Easing.sin);

const hop = (lift: Animated.Value, height: number) => {
  const duration = HOP_MS * Math.sqrt(height);
  return [
    leg(lift, { toValue: -HOP_HEIGHT * height, duration, easing: Easing.out(Easing.quad) }),
    leg(lift, { toValue: 0, duration, easing: Easing.in(Easing.quad) }),
  ];
};

const swell = (breath: Animated.Value, duration: number) =>
  Animated.loop(
    Animated.sequence([1, 0].map((toValue) => leg(breath, { toValue, duration, easing: soft }))),
  );

/** How far off the floor a Kromie is and how full its breath, as its mood has it move. */
export function useKromieMoves(mood: Mood, pace: 'still' | 'lively') {
  const [lift] = useState(() => new Animated.Value(0));
  const [breath] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (pace === 'still') {
      return undefined;
    }
    const breathing = swell(breath, mood === 'busy' ? HURRY_MS : BREATH_MS);
    const hops = Animated.sequence(HOPS.flatMap((height) => hop(lift, height)));
    breathing.start();
    if (mood === 'ready') {
      hops.start();
    }
    return () => {
      hops.stop();
      breathing.stop();
      lift.setValue(0);
    };
  }, [mood, pace, lift, breath]);
  return { lift, breath };
}
