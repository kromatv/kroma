import type { ReactElement } from 'react';
import { type StyleProp, StyleSheet, type TextStyle } from 'react-native';
import type { HostPlace } from './host-place.hook';
import { isWords, type Words } from './words';

type Resolver = (
  styles: unknown,
  options: { writingDirection: 'ltr' | 'rtl' },
) => [string, Record<string, unknown> | undefined];

const resolve = StyleSheet as unknown as Resolver;

const reset = StyleSheet.create({
  text$raw: {
    backgroundColor: 'transparent',
    border: '0 solid black',
    boxSizing: 'border-box',
    color: 'black',
    display: 'inline',
    font: '14px System',
    listStyle: 'none',
    margin: 0,
    padding: 0,
    position: 'relative',
    textAlign: 'start',
    textDecoration: 'none',
    whiteSpace: 'pre-wrap',
    wordWrap: 'break-word',
  },
  oneLine: {
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    wordWrap: 'normal',
  },
  multiLine: {
    display: '-webkit-box',
    maxWidth: '100%',
    overflow: 'clip',
    textOverflow: 'ellipsis',
    WebkitBoxOrient: 'vertical',
  },
} as unknown as Record<string, TextStyle>);

const clamps = new Map<number, TextStyle>();

function clamp(lines: number): TextStyle {
  let style = clamps.get(lines);
  if (!style) {
    style = StyleSheet.create({ clamp: { WebkitLineClamp: lines } as TextStyle }).clamp;
    clamps.set(lines, style);
  }
  return style;
}

const PASS = new Set(['children', 'testID']);

type StaticRest = { children?: Words | null; testID?: string };

/** Whether a string can skip react-native-web's Text: nothing beside its
 *  children and `testID`, children that are only strings and numbers, and no
 *  Text around it, whose span it would be. */
export function isStaticText(
  rest: Readonly<Record<string, unknown>>,
  { insideText }: HostPlace,
): rest is StaticRest {
  if (insideText) {
    return false;
  }
  for (const key in rest) {
    if (!PASS.has(key)) {
      return false;
    }
  }
  const { children, testID } = rest;
  return (testID === undefined || typeof testID === 'string') && isWords(children);
}

interface StaticTextProps extends StaticRest {
  style?: StyleProp<TextStyle>;
  lines?: number;
  growth?: number;
}

/** The `<div>` a react-native-web Text renders, for a string that needs nothing
 *  else from it. A component returns it as its own element, so the string is one
 *  component and not two. */
export function staticText(
  { style, lines, children, testID }: Readonly<StaticTextProps>,
  { direction }: HostPlace,
): ReactElement {
  const many = lines != null && lines > 1;
  const [className, inline] = resolve(
    [
      many && clamp(lines),
      reset.text$raw,
      lines === 1 && reset.oneLine,
      many && reset.multiLine,
      style,
    ],
    { writingDirection: direction },
  );
  return (
    <div dir="auto" className={className} style={inline} data-testid={testID}>
      {children}
    </div>
  );
}
