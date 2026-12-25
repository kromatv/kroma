import { createContext, useContext } from 'react';
import * as ReactNativeWeb from 'react-native-web';
import type { HostPlace } from './host-place.hook';

const TextAncestorContext = ReactNativeWeb.unstable_TextAncestorContext ?? createContext(false);

export function useHostPlace(): HostPlace {
  const { direction } = ReactNativeWeb.useLocaleContext();
  return { direction, insideText: useContext(TextAncestorContext) };
}
