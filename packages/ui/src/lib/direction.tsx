import type { TextDirection } from '@kromatv/i18n';
import { createContext, type ReactNode, use } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';

/** The way the layout runs under it: the app's root states its language's, and
 *  a `<Box dir>` its own. Left to right where nothing says otherwise, as
 *  react-native-web assumes too. */
export const DirectionContext = createContext<TextDirection>('ltr');

/** Which way the layout runs here, for the few values a component computes
 *  rather than lays out: the sign of a slide, a swipe, an offset. Start and end
 *  already follow it, so a laid-out side never needs it. */
export function useDirection(): TextDirection {
  return use(DirectionContext);
}

/** `distance` along the x axis towards the end of the line: to the right left
 *  to right, to the left right to left. For a slide a transform computes. */
export function useTowardsEnd(distance: number): number {
  return useDirection() === 'rtl' ? -distance : distance;
}

const TOKEN = /[^\s,()]+/g;
const SIDE = /\bto ((?:top |bottom )?)(left|right)\b/g;

function turnedAngle(token: string): string {
  const degrees =
    token.length > 3 && token.endsWith('deg') ? Number(token.slice(0, -3)) : Number.NaN;
  return Number.isNaN(degrees) ? token : `${(360 - degrees) % 360}deg`;
}

/** A CSS gradient as it reads in a layout running the other way: each angle
 *  turned about the vertical (`90deg` becomes `270deg`), `to left` and
 *  `to right` swapped. Vertical ramps come back as they were. */
export function mirroredGradient(css: string): string {
  return css
    .replace(TOKEN, turnedAngle)
    .replace(SIDE, (_, vertical: string, side: string) =>
      side === 'left' ? `to ${vertical}right` : `to ${vertical}left`,
    );
}

/** `css`, written for a left to right layout, as the layout here reads it:
 *  mirrored right to left. A scrim darkening the start of the line keeps
 *  darkening it. */
export function useLineGradient(css: string): string;
export function useLineGradient(css: string | undefined): string | undefined;
export function useLineGradient(css: string | undefined): string | undefined {
  const rightToLeft = useDirection() === 'rtl';
  return css !== undefined && rightToLeft ? mirroredGradient(css) : css;
}

/** The two D-pad directions along a line, named by where they walk: `back`
 *  towards its start, `ahead` towards its end. */
export interface LineKeys {
  readonly back: 'left' | 'right';
  readonly ahead: 'left' | 'right';
}

const LINE_KEYS: Readonly<Record<TextDirection, LineKeys>> = {
  ltr: { back: 'left', ahead: 'right' },
  rtl: { back: 'right', ahead: 'left' },
};

/** The keys that walk a line here: left then right in a layout running left
 *  to right, the other way round right to left. */
export function useLineKeys(): LineKeys {
  return LINE_KEYS[useDirection()];
}

const DIRECTED: Readonly<Record<TextDirection, ViewStyle>> = StyleSheet.create({
  ltr: { direction: 'ltr' },
  rtl: { direction: 'rtl' },
});

/** The style that turns a native view's layout one way; a browser reads the
 *  host's `dir` attribute for the same. Null without a direction. */
export function directionStyle(dir: TextDirection | undefined): ViewStyle | null {
  return dir ? DIRECTED[dir] : null;
}

/** `node`, told which way it runs when `dir` says so. */
export function inDirection(dir: TextDirection | undefined, node: ReactNode): ReactNode {
  return dir ? <DirectionContext value={dir}>{node}</DirectionContext> : node;
}
