import type { ViewStyle } from 'react-native';
import { type StyleScope, sharedStyle } from '#ui/core';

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

export interface Edge {
  width: number;
  color: string;
}

/** The border a surface wears on all four sides, or null where it has none or
 *  a side of its own. */
export function uniformEdge(flat: ViewStyle | undefined): Edge | null {
  if (!flat || UNEVEN_KEYS.some((key) => flat[key] != null)) {
    return null;
  }
  const { borderWidth: width, borderColor: color } = flat;
  if (typeof width !== 'number' || width <= 0 || typeof color !== 'string') {
    return null;
  }
  return { width, color };
}

/** A view drawing `edge` over the whole box of the surface it is placed in. */
export function edgeStyle(edge: Edge, corner: number, scope: StyleScope) {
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

/** The one corner a surface states, or null. */
export function cornerOf(flat: ViewStyle | undefined): number | null {
  return typeof flat?.borderRadius === 'number' ? flat.borderRadius : null;
}
