import type { ComponentType } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import {
  activeTheme,
  onPaper,
  resolveStyles,
  type StyleScope,
  sharedStyle,
  styles,
} from '#ui/core';
import type { FrostBackdropProps } from '#ui/components/atoms/frost';
import { glassCoat } from '#ui/lib/glass/glass-coat';
import { BARE, type FrostCoat, type FrostLook, layerCoat } from './frost-coat-types';
import { cornerOf, edgeStyle, uniformEdge } from './frost-edge';

const sDefinition = styles({
  fill: { fill: true, pointerEvents: 'none' },
  clip: { overflow: 'hidden' },
  edgeOff: { borderColor: 'transparent' },
});

function tintOf({ tint, scope }: FrostLook): string {
  return tint ?? (onPaper(activeTheme(scope.theme)) ? 'light' : 'dark');
}

function clippedTo(corner: number | null, scope: StyleScope) {
  return corner === null ? null : sharedStyle(`frost:corner:${corner}`, { radius: corner }, scope);
}

/** A registered platform blur drawn as the surface's first layer, clipped to the
 *  inside of its edge. A surface with a uniform border also gets that border
 *  back above the blur, and `style` takes the surface's own one off. */
function blurCoat(
  surface: StyleProp<ViewStyle>,
  Backdrop: ComponentType<FrostBackdropProps>,
  look: FrostLook,
): FrostCoat {
  const { scope, amount } = look;
  const s = resolveStyles(sDefinition, scope);
  const flat = StyleSheet.flatten(surface);
  const corner = cornerOf(flat);
  const edge = uniformEdge(flat);
  const inner = corner === null || !edge ? corner : Math.max(0, corner - edge.width);
  const backdrop = (
    <Backdrop
      intensity={Math.min(100, amount * 4)}
      tint={tintOf(look)}
      style={[s.fill, s.clip, clippedTo(inner, scope)]}
    />
  );
  if (!edge) {
    return layerCoat(backdrop);
  }
  return layerCoat(
    <>
      {backdrop}
      <View style={edgeStyle(edge, corner ?? 0, scope)} />
    </>,
    s.edgeOff,
  );
}

/** The platform's glass where the shell registered one, else its blur. */
export function frostCoat(surface: StyleProp<ViewStyle>, look: FrostLook): FrostCoat {
  if (look.layerOnly) {
    return BARE;
  }
  if (look.glass) {
    return glassCoat(surface, look.glass, look.scope);
  }
  return look.frost ? blurCoat(surface, look.frost, look) : BARE;
}
