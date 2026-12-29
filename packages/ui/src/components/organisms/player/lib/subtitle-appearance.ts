import type { MessageKey } from '@kromatv/i18n';
import type { ColorValue } from '#ui/core';

/**
 * Subtitle appearance (§8): size, colour, edge, font, opacity, background and
 * window. The option sets are CEA-708 (FCC-required, graded by Samsung's TV
 * certification). Trimming one is a certification defect.
 */

export type SubSize = 'sm' | 'md' | 'lg' | 'xl';
export type SubEdge = 'none' | 'raised' | 'depressed' | 'uniform' | 'shadow';
export type SubFont =
  | 'default'
  | 'monoSerif'
  | 'propSerif'
  | 'monoSans'
  | 'propSans'
  | 'casual'
  | 'cursive'
  | 'smallCaps';

export interface SubtitleAppearance {
  size: SubSize;
  color: string;
  edge: SubEdge;
  font: SubFont;
  /** 20–100 (§8). */
  opacity: number;
  bgColor: string;
  /** 0–100; 0 = no background. */
  bgOpacity: number;
  windowColor: string;
  /** 0–100; 0 = no window. */
  windowOpacity: number;
}

export const SUB_COLORS = [
  '#FFFFFF',
  '#000000',
  '#FF0000',
  '#00FF00',
  '#0000FF',
  '#FFFF00',
  '#FF00FF',
  '#00FFFF',
] as const satisfies readonly ColorValue[];

/** What each colour is called, for a reader who hears the swatch in place of seeing it. */
export const SUB_COLOR_NAME: Record<(typeof SUB_COLORS)[number], MessageKey> = {
  '#FFFFFF': 'player.subColorWhite',
  '#000000': 'player.subColorBlack',
  '#FF0000': 'player.subColorRed',
  '#00FF00': 'player.subColorGreen',
  '#0000FF': 'player.subColorBlue',
  '#FFFF00': 'player.subColorYellow',
  '#FF00FF': 'player.subColorMagenta',
  '#00FFFF': 'player.subColorCyan',
};

/** Deliberately not CEA-708's defaults (white on an opaque black box): a film
 * should open with captions that sit on the picture, not a slab across it. */
export const DEFAULT_SUB_APPEARANCE: SubtitleAppearance = {
  size: 'md',
  color: SUB_COLORS[0],
  edge: 'shadow',
  font: 'default',
  opacity: 100,
  bgColor: '#000000',
  bgOpacity: 0,
  windowColor: '#000000',
  windowOpacity: 0,
};

export const SUB_SIZES: readonly SubSize[] = ['sm', 'md', 'lg', 'xl'];

/** CEA-708 order, also the order ◀▶ steps through them. The single source of
 * truth: a treatment missing here would compile but be unreachable. */
export const SUB_EDGES: readonly SubEdge[] = ['none', 'raised', 'depressed', 'uniform', 'shadow'];
export const SUB_FONTS: readonly SubFont[] = [
  'default',
  'monoSerif',
  'propSerif',
  'monoSans',
  'propSans',
  'casual',
  'cursive',
  'smallCaps',
];

export const MIN_TEXT_OPACITY = 20;

/** Hold a 0-100 percentage inside its range: an rgba() alpha outside 0..1 is an
 * invalid colour, and an invalid colour drops the whole declaration. */
export const clampPct = (n: number): number => Math.max(0, Math.min(100, n));
