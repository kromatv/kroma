import type { ReactNode } from 'react';
import type { FrostLayer } from '../gl-frost/context';
import type { ViewStyle } from 'react-native';

/** The two halves of a frost. Spread `style` onto the surface's own style list,
 *  after its border, and render `layer` as its first child. A browser sets only
 *  `style`; a native blur sets `layer`, and `style` too when the layer redraws
 *  the surface's border above itself. */
export interface FrostCoat {
  style: ViewStyle | null;
  layer: ReactNode;
}

/** The coat of a surface that wears no frost. */
export const BARE: FrostCoat = { style: null, layer: null };

/** Where a frost may come from: the layer under the surface, if any, and
 *  whether that layer is the only source the kit allows. */
export interface FrostReach {
  layer: FrostLayer | null;
  layerOnly: boolean;
}
