import type { StyleProp, ViewStyle } from 'react-native';
import { sharedStyle } from '#ui/core';
import { backdropFrost } from '../style/css';
import { BARE, type FrostCoat, type FrostLook, layerCoat, styleCoat } from './frost-coat-types';
import { FrostMark } from '../gl-frost/mark.component';

const coats = new Map<number, FrostCoat>();

/** The frost layer's mark where the surface sits on one; else nothing where the
 *  kit allows only a layer, else a CSS backdrop blur, one shared coat per strength. */
export function frostCoat(
  _surface: StyleProp<ViewStyle>,
  { amount, scope, source, layerOnly }: FrostLook,
): FrostCoat {
  if (source) {
    return layerCoat(<FrostMark layer={source} />);
  }
  if (layerOnly) {
    return BARE;
  }
  const cached = coats.get(amount);
  if (cached) {
    return cached;
  }
  const coat = styleCoat(sharedStyle(`frost:${amount}`, backdropFrost(amount), scope));
  coats.set(amount, coat);
  return coat;
}
