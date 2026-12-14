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
import { BARE, type FrostCoat, type FrostReach } from './frost-coat-types';

const sDefinition = styles({
  fill: { fill: true, pointerEvents: 'none', z: -1 },
  clip: { overflow: 'hidden' },
  edgeOff: { borderColor: 'transparent' },
});

const UNEVEN_KEYS = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
  'borderTopStartRadius',
  'borderTopEndRadius',
  'borderBottomStartRadius',
  'borderBottomEndRadius',
  'borderTopWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderRightWidth',
  'borderStartWidth',
  'borderEndWidth',
  'borderTopColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderRightColor',
  'borderStartColor',
  'borderEndColor',
] as const;

interface Edge {
  width: number;
  color: string;
}

function uniformEdge(flat: ViewStyle | undefined): Edge | null {
  if (!flat || UNEVEN_KEYS.some((key) => flat[key] != null)) {
    return null;
  }
  const { borderWidth: width, borderColor: color } = flat;
  if (typeof width !== 'number' || width <= 0 || typeof color !== 'string') {
    return null;
  }
  return { width, color };
}

function edgeStyle(edge: Edge, corner: number, scope: StyleScope) {
  const out = -edge.width;
  return sharedStyle(
    `frost:edge:${edge.width}:${edge.color}:${corner}`,
    {
      absolute: true,
      top: out,
      bottom: out,
      start: out,
      end: out,
      borderWidth: edge.width,
      borderColor: edge.color,
      radius: corner,
      pointerEvents: 'none',
    },
    scope,
  );
}

function cornerOf(flat: ViewStyle | undefined): number | null {
  return typeof flat?.borderRadius === 'number' ? flat.borderRadius : null;
}

interface BlurAt {
  amount: number;
  tint: string | undefined;
  corner: number | null;
}

function blurLayer(Backdrop: ComponentType<FrostBackdropProps>, at: BlurAt, scope: StyleScope) {
  const s = resolveStyles(sDefinition, scope);
  return (
    <Backdrop
      intensity={Math.min(100, at.amount * 4)}
      tint={at.tint ?? (onPaper(activeTheme(scope.theme)) ? 'light' : 'dark')}
      style={[
        s.fill,
        s.clip,
        at.corner === null
          ? null
          : sharedStyle(`frost:corner:${at.corner}`, { radius: at.corner }, scope),
      ]}
    />
  );
}

/** A registered platform blur drawn as the surface's first layer, clipped to the
 *  inside of its edge. A surface with a uniform border also gets that border
 *  back above the blur, and `style` takes the surface's own one off. */
export function frostCoat(
  surface: StyleProp<ViewStyle>,
  amount: number,
  tint: string | undefined,
  Backdrop: ComponentType<FrostBackdropProps> | null,
  scope: StyleScope,
  reach: FrostReach,
): FrostCoat {
  if (!Backdrop || reach.layerOnly) {
    return BARE;
  }
  const flat = StyleSheet.flatten(surface);
  const corner = cornerOf(flat);
  const edge = uniformEdge(flat);
  const inner = corner === null || !edge ? corner : Math.max(0, corner - edge.width);
  const backdrop = blurLayer(Backdrop, { amount, tint, corner: inner }, scope);
  if (!edge) {
    return { style: null, layer: backdrop };
  }
  return {
    style: resolveStyles(sDefinition, scope).edgeOff,
    layer: (
      <>
        {backdrop}
        <View style={edgeStyle(edge, corner ?? 0, scope)} />
      </>
    ),
  };
}
