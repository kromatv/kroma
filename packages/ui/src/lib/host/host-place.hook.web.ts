import { createContext, useContext } from 'react';
import * as ReactNativeWeb from 'react-native-web';
import type { HostPlace } from './host-place.hook';

// Only this repository's patch exports it: an app that installs the kit from npm has the original.
const TextAncestor = ReactNativeWeb.unstable_TextAncestorContext ?? createContext(false);

export function useHostPlace(): HostPlace {
  const { direction } = ReactNativeWeb.useLocaleContext();
  return { direction, insideText: useContext(TextAncestor) };
}
