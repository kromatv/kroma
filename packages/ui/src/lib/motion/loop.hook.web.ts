import { sharedStyle, useStyleScope } from '#ui/core';
// react-native-web drops `useNativeDriver`, which leaves a JS timer writing a style every frame.
// `animationKeyframes` compiles to a real @keyframes rule, on Chromium 53 too.

import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

export type LoopKind = 'spin' | 'sweep' | 'pulse' | 'blink' | 'halo';

const PULSE_LOW = 0.55;

// Two fifths of the track: 250% of the segment's own width is 100% of its parent's.
const SWEEP_WIDTH = '40%';

const HALO_OPACITY = 0.35;
const HALO_FROM = 0.8;
const HALO_TO = 1.3;

type CssStep = ViewStyle & { transform?: string; animationTimingFunction?: string };

/** react-native-web's keyframe extension, absent from React Native's types. */
type CssLoop = ViewStyle & {
  animationKeyframes?: Record<string, CssStep>[];
  animationTimingFunction?: string;
  animationIterationCount?: string;
};

// `StyleSheet.create` turns `animationKeyframes` into a rule and gives back registry keys: spread
// one into a new object and the animation is lost.
const KEYFRAMES: Record<LoopKind, CssLoop> = {
  spin: {
    animationKeyframes: [
      { '0%': { transform: 'rotate(0deg)' }, '100%': { transform: 'rotate(360deg)' } },
    ],
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  },
  sweep: {
    width: SWEEP_WIDTH,
    animationKeyframes: [
      { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(250%)' } },
    ],
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  pulse: {
    animationKeyframes: [
      { '0%': { opacity: PULSE_LOW }, '50%': { opacity: 1 }, '100%': { opacity: PULSE_LOW } },
    ],
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  blink: {
    animationKeyframes: [{ '0%': { opacity: 1 }, '50%': { opacity: 0 }, '100%': { opacity: 1 } }],
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  halo: {
    // React Native's `Easing.ease` is cubic-bezier(0.42, 0, 1, 1), which CSS calls `ease-in`.
    animationKeyframes: [
      {
        '0%': {
          opacity: HALO_OPACITY,
          transform: `scale(${HALO_FROM})`,
          animationTimingFunction: 'ease-out',
        },
        '50%': {
          opacity: 0,
          transform: `scale(${HALO_TO})`,
          animationTimingFunction: 'ease-in',
        },
        '100%': { opacity: HALO_OPACITY, transform: `scale(${HALO_FROM})` },
      },
    ],
    animationIterationCount: 'infinite',
  },
};

const loops = StyleSheet.create(KEYFRAMES);

/** A style that loops for as long as it is mounted, or `null` when `active` is
 * false. Plain styles, so it rides on the `Animated.View` the native half needs. */
export function useLoop(kind: LoopKind, ms: number, active = true): StyleProp<ViewStyle> {
  const scope = useStyleScope();

  if (!active) {
    return null;
  }
  return [loops[kind], sharedStyle(`loop:${ms}`, { animationDuration: `${ms}ms` }, scope)];
}
