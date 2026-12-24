// A box nothing measures, presses or refers to, drawn as the <div> react-native-web
// would have drawn, without the View around it: no layout observer, no responder,
// no platform methods, no merged refs. The same reset class and the same compiled
// classes, so the element paints identically.

import type { ReactElement, ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { type HostPlace, useHostPlace } from './host-place.hook';

type Resolver = (
  styles: unknown,
  options: { writingDirection: HostPlace['direction'] },
) => [string, Record<string, unknown> | undefined];

const resolve = StyleSheet as unknown as Resolver;

const reset = StyleSheet.create({
  view$raw: {
    alignContent: 'flex-start',
    alignItems: 'stretch',
    backgroundColor: 'transparent',
    border: '0 solid black',
    boxSizing: 'border-box',
    display: 'flex',
    flexBasis: 'auto',
    flexDirection: 'column',
    flexShrink: 0,
    listStyle: 'none',
    margin: 0,
    minHeight: 0,
    minWidth: 0,
    padding: 0,
    position: 'relative',
    textDecoration: 'none',
    zIndex: 0,
  } as ViewStyle,
} as Record<string, ViewStyle>);

const PASS = new Set(['testID', 'dataSet']);

const hyphenate = (key: string) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** Whether a static host answers a ref as a View does: a `<div>` has none of
 *  its measuring methods. */
export const HOLDS_REF = false;

/** Whether a box can skip react-native-web's View: nothing beside its style and
 *  children but `testID` and `dataSet`, and no Text around it. */
export function isStaticHost(
  rest: Readonly<Record<string, unknown>>,
  { insideText }: HostPlace,
): boolean {
  if (insideText) {
    return false;
  }
  for (const key in rest) {
    if (!PASS.has(key)) {
      return false;
    }
  }
  return true;
}

interface StaticViewProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  testID?: string;
  dataSet?: Record<string, string | number | undefined>;
}

/** The `<div>` a react-native-web View renders, for a box that needs nothing
 *  else from it. A component returns it as its own element, so the box is one
 *  component and not two. */
export function staticView(
  { style, children, testID, dataSet }: Readonly<StaticViewProps>,
  { direction }: HostPlace,
): ReactElement {
  const [className, inline] = resolve([reset.view$raw, style], { writingDirection: direction });
  const data: Record<string, string | number> = {};
  if (dataSet) {
    for (const [key, value] of Object.entries(dataSet)) {
      if (value !== undefined) {
        data[`data-${hyphenate(key)}`] = value;
      }
    }
  }
  return (
    <div className={className} style={inline} data-testid={testID} {...data}>
      {children}
    </div>
  );
}

/** `staticView` where a component is asked for. */
export function StaticView(props: Readonly<StaticViewProps>) {
  return staticView(props, useHostPlace());
}
