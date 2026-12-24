import type { ComponentType } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { resolveStyles, type StyleScope, sharedStyle, styles } from '#ui/core';
import type { GlassBackdropProps } from '#ui/components/atoms/frost';
import type { FrostCoat, FrostLook } from '#ui/lib/surface/frost-coat-types';
import { cornerOf, edgeStyle, uniformEdge } from '#ui/lib/surface/frost-edge';
import { type GlassWash, glassWash, isPlainEdge, lensWash } from './glass-wash';

const sDefinition = styles({
  bare: { bg: 'transparent', borderColor: 'transparent' },
});

const CORNERS = [
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
  'borderTopStartRadius',
  'borderTopEndRadius',
  'borderBottomStartRadius',
  'borderBottomEndRadius',
] as const;

function cornersOf(flat: ViewStyle): ViewStyle {
  const corners: ViewStyle = {};
  for (const key of CORNERS) {
    corners[key] = flat[key];
  }
  return corners;
}

function wholeBox(flat: ViewStyle, scope: StyleScope) {
  const out = typeof flat.borderWidth === 'number' ? -flat.borderWidth : 0;
  return sharedStyle(
    `glass:box:${out}`,
    { absolute: true, top: out, bottom: out, start: out, end: out, pointerEvents: 'none' },
    scope,
  );
}

function edgeOver(flat: ViewStyle, { tint }: GlassWash, scope: StyleScope) {
  const edge = uniformEdge(flat);
  if (!edge || (tint === 'dark' && isPlainEdge(edge.color))) {
    return null;
  }
  return <View style={edgeStyle(edge, cornerOf(flat) ?? 0, scope)} />;
}

/** The platform's glass standing in for a surface's own paint: its fill becomes
 *  the wash the glass is tinted with, and the rim of the glass its edge. An
 *  edge the rim cannot stand in for is drawn again above the glass: one in
 *  colour, and any on a light glass, whose rim is white. */
export function glassCoat(
  surface: StyleProp<ViewStyle>,
  Glass: ComponentType<GlassBackdropProps>,
  look: Pick<FrostLook, 'kind' | 'scope'>,
): FrostCoat {
  const { kind, scope } = look;
  const wash = kind === 'lens' ? lensWash : glassWash;
  const layerFor = (painted: StyleProp<ViewStyle>) => {
    const flat = StyleSheet.flatten([surface, painted]) ?? {};
    const washed = wash(flat.backgroundColor, look);
    return (
      <>
        <Glass kind={kind} {...washed} style={[wholeBox(flat, scope), cornersOf(flat)]} />
        {edgeOver(flat, washed, scope)}
      </>
    );
  };
  return {
    style: resolveStyles(sDefinition, scope).bare,
    layer: layerFor(null),
    layerFor,
  };
}
