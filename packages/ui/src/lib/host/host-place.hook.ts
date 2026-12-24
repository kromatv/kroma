import { use } from 'react';
import { unstable_TextAncestorContext as TextAncestor } from 'react-native';

/** What an element is drawn in: the way it is laid out, and whether a Text
 *  holds it. */
export interface HostPlace {
  readonly direction: 'ltr' | 'rtl';
  readonly insideText: boolean;
}

const ALONE: HostPlace = { direction: 'ltr', insideText: false };
const INSIDE: HostPlace = { direction: 'ltr', insideText: true };

/** React Native lays its views out by itself, so the direction is not read. */
export const useHostPlace = (): HostPlace => (use(TextAncestor) ? INSIDE : ALONE);
