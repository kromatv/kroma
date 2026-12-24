import { activeTheme, type StyleScope } from '#ui/core';
import { channelsOf, isLight, type Rgb } from '#ui/core/channels';
import { splitAlpha } from '#ui/core/tokens/colors';
import type { FrostLook } from '#ui/lib/surface/frost-coat-types';

/** The colour a glass is tinted with, and the ground it reads as. */
export interface GlassWash {
  wash: string;
  tint: 'light' | 'dark';
}

type WashLook = Pick<FrostLook, 'kind' | 'scope'>;

const COVER = 0.55;
const CLEAR_ON_PAPER = 0.7;
const HIDES = 0.9;
const BLACK: Rgb = [0, 0, 0];
const GREY = 24;

function over(ground: Rgb, fill: Rgb, alpha: number): Rgb {
  const at = (channel: 0 | 1 | 2) =>
    Math.round(ground[channel] + (fill[channel] - ground[channel]) * alpha);
  return [at(0), at(1), at(2)];
}

const inkOn = (paint: Rgb) => (isLight(paint) ? 'light' : 'dark');

const isGrey = (paint: Rgb) => Math.max(...paint) - Math.min(...paint) <= GREY;

function bleached(paint: Rgb): Rgb {
  const top = Math.max(...paint);
  return isLight(paint) && isGrey(paint) ? [top, top, top] : paint;
}

function painted(fill: unknown, scope: StyleScope) {
  const { color, opacity } = splitAlpha(typeof fill === 'string' ? fill : 'transparent');
  const ground = channelsOf(activeTheme(scope.theme).colors.surface1) ?? BLACK;
  return { ground, paint: channelsOf(color), opacity };
}

/** The wash of a glass that stands in for `fill`. A heavy fill is thinned to let
 *  the picture through and a light one is topped up with the theme's ground, so
 *  every glass covers as much. A `bar` is clear glass, which covers less by
 *  itself, so on a light theme it is washed more. An off-white becomes a pure
 *  one: glass turns its faint yellow into olive over a dark picture. */
export function glassWash(fill: unknown, { kind, scope }: WashLook): GlassWash {
  const { ground, paint, opacity } = painted(fill, scope);
  const least = kind === 'bar' && isLight(ground) ? CLEAR_ON_PAPER : COVER;
  const mixed = bleached(paint ? over(ground, paint, Math.min(1, opacity / least)) : ground);
  const cover = paint && opacity >= HIDES ? opacity : least;
  return { wash: `rgba(${mixed.join(', ')}, ${cover})`, tint: inkOn(mixed) };
}

/** The wash of a glass that stands on another one: `fill` as it is, since the
 *  glass under it already covers what is behind. */
export function lensWash(fill: unknown, { scope }: WashLook): GlassWash {
  const { ground, paint, opacity } = painted(fill, scope);
  const [shown, cover] = paint ? ([paint, opacity] as const) : ([ground, 0] as const);
  return { wash: `rgba(${shown.join(', ')}, ${cover})`, tint: inkOn(over(ground, shown, cover)) };
}

/** Whether an edge only sets its surface off, which the rim of a glass already
 *  does, rather than saying something in colour. */
export function isPlainEdge(edge: string): boolean {
  const paint = channelsOf(edge);
  return paint === null || isGrey(paint);
}
