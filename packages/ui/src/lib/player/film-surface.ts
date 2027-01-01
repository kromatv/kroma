import { Platform } from 'react-native';

const SCALES_A_SURFACE_SINCE = 26;

/** What a film is drawn on in a page that is scaled: a surface of its own, which keeps HDR, or a
 *  texture of the page on an Android too old to scale that surface with the page. */
export function filmSurface(): 'surfaceView' | 'textureView' {
  const isTooOld = Platform.OS === 'android' && Platform.Version < SCALES_A_SURFACE_SINCE;
  return isTooOld ? 'textureView' : 'surfaceView';
}
