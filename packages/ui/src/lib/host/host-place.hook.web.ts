import { useContext } from 'react';
import { unstable_TextAncestorContext, useLocaleContext } from 'react-native-web';
import type { HostPlace } from './host-place.hook';

export function useHostPlace(): HostPlace {
  const { direction } = useLocaleContext();
  return { direction, insideText: useContext(unstable_TextAncestorContext) };
}
