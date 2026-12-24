// The classes a registered style compiles to, for an element react-native-web
// never renders: an <img>, an <svg>, a client's own <div>. A style handed here
// unregistered paints nothing and, on a dev server, is named in the console.

import type { TextDirection } from '@kromatv/i18n';
import { StyleSheet } from 'react-native';
import { webDocument } from '#ui/lib/dom/dom';
import { WEB } from '#ui/lib/platform';

type Resolver = (
  styles: unknown,
  options: { writingDirection: TextDirection },
) => [string, unknown];

type Layer = object | null | undefined | false;

const pageDirection = (): TextDirection =>
  webDocument()?.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';

/** The class names `layers` compile to, laid out the way the page is written:
 *  a start or an end lands on the side `<html dir>` names. Undefined off the
 *  browser targets, and for no style at all. */
export function classes(...layers: Layer[]): string | undefined {
  if (!WEB) {
    return undefined;
  }
  const resolve = StyleSheet as unknown as Resolver;
  return resolve(layers, { writingDirection: pageDirection() })[0] || undefined;
}
