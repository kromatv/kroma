function loadCamera(): typeof import('expo-camera') | null {
  try {
    return require('expo-camera');
  } catch {
    return null;
  }
}

/** The camera, or null in a binary built before the module was added: a static
 *  import would crash such a build at boot. */
export const camera = loadCamera();
