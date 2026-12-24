import type { ReactElement } from 'react';
import type { ViewProps } from 'react-native';
import type { HostPlace } from './host-place.hook';
import { NativeView } from '#ui/lib/host/native-host';

// The names React Native's View puts into the platform's own before it draws.
const TRANSLATED = new Set([
  'aria-busy',
  'aria-checked',
  'aria-disabled',
  'aria-expanded',
  'aria-hidden',
  'aria-label',
  'aria-labelledby',
  'aria-live',
  'aria-selected',
  'aria-valuemax',
  'aria-valuemin',
  'aria-valuenow',
  'aria-valuetext',
  'dir',
  'focusable',
  'id',
  'isTVSelectable',
  'scrollSnapAlign',
  'scrollSnapOffset',
  'tabIndex',
  'tvFocusable',
]);

/** Whether a static host answers a ref as a View does. */
export const HOLDS_REF = true;

/** Whether a box can skip React Native's View: nothing in it to translate, and
 *  no Text around it. */
export function isStaticHost(
  rest: Readonly<Record<string, unknown>>,
  { insideText }: HostPlace,
): boolean {
  if (insideText) {
    return false;
  }
  for (const key in rest) {
    if (TRANSLATED.has(key) && rest[key] !== undefined) {
      return false;
    }
  }
  return true;
}

/** The platform's view a box is, returned by a component as its own element. */
export function staticView(props: Readonly<ViewProps>, _place: HostPlace): ReactElement {
  return <NativeView {...props} />;
}

export { NativeView as StaticView } from '#ui/lib/host/native-host';
