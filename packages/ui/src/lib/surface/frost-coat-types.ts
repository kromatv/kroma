import type { ComponentType, ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type {
  FrostBackdropProps,
  GlassBackdropProps,
  GlassKind,
} from '#ui/components/atoms/frost';
import type { StyleScope } from '#ui/core';
import type { FrostLayer } from '../gl-frost/context';

/** The two halves of a frost. Spread `style` onto the surface's own style list,
 *  after its fill and its border, and render `layer` as its first child. A
 *  browser sets only `style`; a native blur sets `layer`, and `style` too when
 *  the layer redraws the surface's border above itself; a glass sets both, since
 *  it stands in for the surface's own fill and edge. */
export interface FrostCoat {
  style: ViewStyle | null;
  layer: ReactNode;
  /** `layer` for a surface that repaints itself, given the paint it wears now:
   *  a control hands it the slot its hover and its press recolour. */
  layerFor: (painted: StyleProp<ViewStyle>) => ReactNode;
}

const NO_LAYER = () => null;

/** The coat of a surface that wears no frost. */
export const BARE: FrostCoat = { style: null, layer: null, layerFor: NO_LAYER };

/** A coat of style alone. */
export function styleCoat(style: ViewStyle): FrostCoat {
  return { ...BARE, style };
}

/** A coat whose layer is the same whatever the surface paints. */
export function layerCoat(layer: ReactNode, style: ViewStyle | null = null): FrostCoat {
  return { style, layer, layerFor: () => layer };
}

/** What a frost is drawn with. */
export interface FrostLook {
  kind: GlassKind;
  amount: number;
  tint: string | undefined;
  scope: StyleScope;
  /** The blur view and the glass the shell registered, if any. */
  frost: ComponentType<FrostBackdropProps> | null;
  glass: ComponentType<GlassBackdropProps> | null;
  /** The drawn frost layer under the surface, if any. */
  source: FrostLayer | null;
  /** Whether that layer is the only blur the kit allows. */
  layerOnly: boolean;
}
