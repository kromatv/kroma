import { sharedStyle, useStyleScope } from '#ui/core';
// react-native-web drops `useNativeDriver`, and a JS timer behind a full-screen still ran at 3 fps
// on a 4K panel. A real @keyframes rule lets the compositor own the drift.

import { useMemo } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

import { COVER_FILTER } from '#ui/lib/brand/splash-look';
import type { DriftSpec } from './splash-motion.hook';

/** react-native-web's keyframe extension, absent from React Native's style types. */
export type CssDrift = ViewStyle & {
  animationKeyframes?: Record<string, { transform?: string }>[];
  animationTimingFunction?: string;
  animationDuration?: string;
  animationIterationCount?: string;
  animationFillMode?: string;
  willChange?: string;
};

// At a few pixels a second, ten steps stay below a pixel and leave most frames with no full-screen
// work.
const STEP_HZ = 10;

function steps(spec: Readonly<DriftSpec>): number {
  return Math.max(1, Math.round((spec.ms / 1000) * STEP_HZ));
}

function frames(spec: Readonly<DriftSpec>): CssDrift {
  const { x, y, zoom } = spec;
  // The scale is constant: a compositor moves a texture for free and draws it again when its scale
  // changes.
  const out = `translate(${x * 100}%, ${y * 100}%) scale(${zoom})`;
  const back = `translate(${-x * 100}%, ${-y * 100}%) scale(${zoom})`;
  return {
    animationKeyframes: [{ '0%': { transform: out }, '100%': { transform: back } }],
    // Stepped: a full-screen layer in motion is composited again under every overlay (40 fps
    // against 60).
    animationTimingFunction: `steps(${steps(spec)}, end)`,
    animationIterationCount: '1',
    animationFillMode: 'forwards',
    // So the first frame of the drift does not also promote the layer.
    willChange: 'transform',
    backfaceVisibility: 'hidden',
  };
}

// `StyleSheet.create` gives back registry keys: spread one into a new object and the animation is
// lost.
const sheets = new Map<string, ViewStyle>();
function sheet(spec: Readonly<DriftSpec>): ViewStyle {
  const key = `${spec.x}|${spec.y}|${spec.zoom}|${steps(spec)}`;
  const held = sheets.get(key);
  if (held) {
    return held;
  }
  const made = StyleSheet.create({ drift: frames(spec) }).drift;
  sheets.set(key, made);
  return made;
}

/**
 * The drift for the artwork layer: a slow pan across a frame held oversized for
 * it, one way, from the moment the layer mounts. Plain styles, so it rides on the `Animated.View`
 * the native half needs.
 */
export function useDrift(spec: Readonly<DriftSpec>): StyleProp<ViewStyle> {
  const scope = useStyleScope();

  const { x, y, zoom, ms, width, height } = spec;
  return useMemo(() => {
    // A zero-height box is the frame before layout.
    if (!width || !height) {
      return null;
    }
    return [
      sheet({ x, y, zoom, ms, width, height }),
      sharedStyle(`splash:drift:${ms}`, { animationDuration: `${ms}ms` }, scope),
    ];
  }, [x, y, zoom, ms, width, height, scope]);
}

/** The colour grade for the artwork.
 *
 * It rides the IMAGE, never the drifting view above it: a filter is re-run over
 * whatever its element renders, so on the animated node it re-graded a
 * full-screen still every frame it moved. Held on something that never moves,
 * it is rasterised once and the drift transforms the result. */
export const GRADE: StyleProp<ViewStyle> = StyleSheet.create({
  grade: { filter: COVER_FILTER },
}).grade;
