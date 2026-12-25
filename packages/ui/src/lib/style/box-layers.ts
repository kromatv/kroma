import { resolveStyles, type StyleScope, styles } from '#ui/core';
import { DEFAULT_STYLE_SCOPE } from '#ui/core/style-scope';
// A native <Focusable> is two views. Flex, size, margins and position go to the outer one, or a
// face's `flex: 1` would resolve against a box of no width. The rest is the face.

import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

/** The props that can make the box larger than its face, which only then grows. For the others it
 * would fill whatever height the parent offered. */
const SIZING_PROPS = new Set([
  'flex',
  'flexGrow',
  'flexBasis',
  'alignSelf',
  'width',
  'height',
  'minWidth',
  'minHeight',
  'aspectRatio',
]);

const BOX_PROPS = new Set([
  ...SIZING_PROPS,
  'flexShrink',
  'maxWidth',
  'maxHeight',
  'margin',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'marginHorizontal',
  'marginVertical',
  'marginStart',
  'marginEnd',
  'position',
  'top',
  'right',
  'bottom',
  'left',
  'start',
  'end',
  'zIndex',
]);

const sDefinition = styles({
  /** Growing keeps the size its content gives it, where `flex: 1` would zero the basis. */
  faceFill: { grow: 1 },
});

const pinned = (flat: Record<string, unknown>, from: string, to: string) =>
  flat[from] != null && flat[to] != null;

function pinnedOpen(flat: Record<string, unknown>): boolean {
  if (flat.position !== 'absolute') {
    return false;
  }
  return (
    pinned(flat, 'top', 'bottom') || pinned(flat, 'left', 'right') || pinned(flat, 'start', 'end')
  );
}

/**
 * One authored control style as the two views it has to drive on native.
 * `box` is undefined when the style is pure paint, which is the common case and
 * lets the caller leave the outer view unstyled.
 */
export function splitBoxLayers(
  style: StyleProp<ViewStyle>,
  scope: StyleScope = DEFAULT_STYLE_SCOPE,
): {
  box?: ViewStyle;
  face: StyleProp<ViewStyle>;
} {
  const flat = StyleSheet.flatten(style) as Record<string, unknown> | undefined;
  if (!flat) {
    return { face: style };
  }
  const box: Record<string, unknown> = {};
  const face: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) {
    (BOX_PROPS.has(key) ? box : face)[key] = value;
  }
  const placed = Object.keys(box);
  if (placed.length === 0) {
    return { face: style };
  }
  const sized = placed.some((key) => SIZING_PROPS.has(key)) || pinnedOpen(flat);
  return {
    box: box,
    face: sized ? [face, resolveStyles(sDefinition, scope).faceFill] : face,
  };
}
