// Type roles, the source of truth for both renderers (see ../../../vite/tokens.ts).
// Roles store the authored ratio/em and derive the absolute px React Native
// needs, rather than storing px and dividing back (which round-trips lossily).

import type { TextStyle } from 'react-native';
import type { TokenOf } from './registry';

export const fonts = {
  display: 'Schibsted Grotesk',
  ui: 'Hanken Grotesk',
  mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;

/** The families KROMA serves as woff2. `mono` is absent on purpose: it is a
 *  system stack, so there is no file to name, fingerprint or preload. */
export const SELF_HOSTED: readonly string[] = [fonts.display, fonts.ui];

/** What a family paints with: a self-hosted face carries the system fallbacks
 *  it is served beside, any other family is written as given. */
export function fontStack(family: string): string {
  return SELF_HOSTED.includes(family) ? `"${family}", system-ui, sans-serif` : family;
}

/** Families a theme adds. Augment it and the name is legal wherever a family is
 *  written: a `font:` shorthand, a role's `family` (see `ColorRegistry`). */
// oxlint-disable-next-line typescript/no-empty-interface -- an augmentation point is empty by design
export interface FontRegistry {}

export type FontToken = TokenOf<typeof fonts, FontRegistry>;

/** Tracking as authored, in em. */
export const tracking = {
  overline: 0.12,
  overlineTv: 0.22,
  display: -0.02,
  section: 0.04,
  footnote: 0.02,
  code: 0.0833,
} as const;

/** How far a role follows the system text size, as a multiple of its size,
 *  read off Apple's Dynamic Type table (HIG, Typography): `body` is Body from
 *  Large to AX5 (17 to 53 pt), `largeTitle` is Large Title (34 to 60 pt),
 *  `standard` stops at xxxLarge, the largest standard size (Body 17 to 23 pt).
 *  A role's `grow` names one; a role that states none grows as `body`. */
export const growth = {
  body: 3.1,
  largeTitle: 1.75,
  standard: 1.35,
  none: 1,
} as const;

export interface TypeSpec {
  family: FontToken;
  weight: '400' | '500' | '600' | '700' | '800';
  size: number;
  /** Line height as a multiple of `size`. */
  ratio: number;
  em?: number;
  uppercase?: boolean;
  grow?: number;
}

/** A role's finished style: px off the browser, and on one the custom
 *  properties the token sheet publishes it as, which a theme rewrites. */
export type RoleStyle = Omit<
  TextStyle,
  'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing'
> & {
  fontSize?: number | string;
  lineHeight?: number | string;
  fontWeight?: string;
  letterSpacing?: number | string;
};

/** Size-only tokens for custom layouts that supply their own weight and leading.
 * Complete text styles use the authored type roles below. */
export const fontSizes = {
  micro: 10,
  microRaised: 10.5,
  overlineRaised: 11.5,
  caption: 12,
  captionRaised: 12.5,
  metaRaised: 13.5,
  compactLabel: 14,
  compactLabelRaised: 14.5,
  largeLabel: 18,
  controlTitle: 19,
  tileTitle: 23,
  panelTitle: 24,
  mobileDisplay: 34,
  pageTitle: 36,
  pageTitleMedium: 40,
  browseTitle: 46,
  pageTitleWide: 48,
  pageTitleTv: 56,
} as const;

export const typeSpec = {
  hero: {
    family: 'display',
    weight: '700',
    size: 66,
    ratio: 0.98,
    em: tracking.display,
    grow: growth.none,
  },
  h1: {
    family: 'display',
    weight: '700',
    size: 38,
    ratio: 1.23,
    em: tracking.display,
    grow: growth.standard,
  },
  heading: {
    family: 'display',
    weight: '700',
    size: 30,
    ratio: 1.23,
    em: tracking.display,
    grow: growth.largeTitle,
  },
  subheading: {
    family: 'display',
    weight: '700',
    size: 26,
    ratio: 1.23,
    em: tracking.display,
    grow: growth.largeTitle,
  },
  h2: {
    family: 'display',
    weight: '700',
    size: 22,
    ratio: 1.23,
    em: tracking.display,
    grow: growth.largeTitle,
  },
  title: {
    family: 'display',
    weight: '700',
    size: 20,
    ratio: 1.23,
    em: tracking.display,
    grow: growth.largeTitle,
  },
  cardTitle: {
    family: 'display',
    weight: '700',
    size: 17,
    ratio: 1.23,
    em: tracking.display,
    grow: growth.largeTitle,
  },
  body: { family: 'ui', weight: '400', size: 16, ratio: 1.55, grow: growth.body },
  label: { family: 'ui', weight: '600', size: 15, ratio: 1.3, grow: growth.body },
  meta: { family: 'ui', weight: '500', size: 13, ratio: 1.4, grow: growth.body },
  overline: {
    family: 'ui',
    weight: '700',
    size: 11,
    ratio: 1.25,
    em: tracking.overline,
    uppercase: true,
    grow: growth.standard,
  },
  // The 10-foot tier, authored again for three metres rather than scaled up
  // from the phone's, and written here in descending size so the file IS the
  // ladder. Two faces run down it: `display` carries the headings, `ui` carries
  // everything read as text, and a role never crosses from one to the other.
  // The leading tightens as the size grows, which is the one thing worth taking
  // from a utility scale: a step is a size AND its leading, never a size alone.
  codeTv: {
    family: 'display',
    weight: '700',
    size: 96,
    ratio: 1,
    em: tracking.code,
    grow: growth.standard,
  },
  heroTv: {
    family: 'display',
    weight: '700',
    size: 82,
    ratio: 0.96,
    em: tracking.display,
    grow: growth.standard,
  },
  bannerTv: {
    family: 'display',
    weight: '700',
    size: 59,
    ratio: 0.98,
    em: tracking.display,
    grow: growth.standard,
  },
  titleTv: {
    family: 'display',
    weight: '600',
    size: 44,
    ratio: 1,
    em: tracking.display,
    grow: growth.standard,
  },
  headingTv: {
    family: 'display',
    weight: '600',
    size: 32,
    ratio: 1.05,
    em: tracking.display,
    grow: growth.standard,
  },
  subheadingTv: {
    family: 'display',
    weight: '600',
    size: 28,
    ratio: 1.07,
    em: tracking.display,
    grow: growth.standard,
  },
  bodyTv: { family: 'ui', weight: '400', size: 20, ratio: 1.5, grow: growth.standard },
  leadTv: { family: 'ui', weight: '500', size: 17, ratio: 1.4, grow: growth.standard },
  labelTv: { family: 'ui', weight: '600', size: 17, ratio: 1.3, grow: growth.standard },
  strongTv: { family: 'ui', weight: '700', size: 17, ratio: 1.3, grow: growth.standard },
  captionTv: { family: 'ui', weight: '400', size: 15, ratio: 1.47, grow: growth.standard },
  metaTv: { family: 'ui', weight: '500', size: 15, ratio: 1.4, grow: growth.standard },
  sectionTv: {
    family: 'ui',
    weight: '700',
    size: 15,
    ratio: 1.2,
    em: tracking.section,
    grow: growth.standard,
  },
  footnoteTv: {
    family: 'ui',
    weight: '600',
    size: 13,
    ratio: 1.23,
    em: tracking.footnote,
    grow: growth.standard,
  },
  /** The eyebrow at 10-foot distance: authored wider, not the phone's tracking
   * scaled up. `fontSize` may be overridden - <Text> re-derives from the em. */
  overlineTv: {
    family: 'ui',
    weight: '700',
    size: 13,
    ratio: 1.23,
    em: tracking.overlineTv,
    uppercase: true,
    grow: growth.standard,
  },
} as const satisfies Record<string, TypeSpec>;

/** The base tier, largest first: what the web client, the desktop shell and the
 *  phone-facing components read. Same order and the same purpose as
 *  {@link TV_RAMP}. */
export const BASE_RAMP = [
  'hero',
  'h1',
  'heading',
  'subheading',
  'h2',
  'title',
  'cardTitle',
  'body',
  'label',
  'meta',
  'overline',
] as const satisfies readonly (keyof typeof typeSpec)[];

/** The 10-foot tier, largest first. The ramp's own order, so a caller reaching
 *  for "one step down" reads it off rather than guessing, and so the invariants
 *  that keep it a ramp have something to run over. */
export const TV_RAMP = [
  'codeTv',
  'heroTv',
  'bannerTv',
  'titleTv',
  'headingTv',
  'subheadingTv',
  'bodyTv',
  'leadTv',
  'labelTv',
  'strongTv',
  'captionTv',
  'metaTv',
  'sectionTv',
  'footnoteTv',
  'overlineTv',
] as const satisfies readonly (keyof typeof typeSpec)[];

/** Roles a theme adds. Augment it and the name is legal wherever a role is
 *  written: a recipe's `text:` shorthand, <Text variant> (see `ColorRegistry`). */
// oxlint-disable-next-line typescript/no-empty-interface -- an augmentation point is empty by design
export interface TypeRoleRegistry {}

export type TypeRole = TokenOf<typeof typeSpec, TypeRoleRegistry>;

const px = (n: number) => Math.round(n * 100) / 100;

/**
 * Derives the finished text styles from the authored specs against a set of
 * families. Parameterised because a theme can restate either side: `createTheme`
 * re-derives, so a swapped display font reaches every role that names it.
 */
export function toType(
  spec: Readonly<Record<string, TypeSpec>>,
  families: Readonly<Record<string, string>>,
): Record<string, TextStyle> {
  const out: Record<string, TextStyle> = {};
  for (const [role, s] of Object.entries(spec)) {
    out[role] = {
      fontFamily: families[s.family as string] ?? s.family,
      fontWeight: s.weight,
      fontSize: s.size,
      lineHeight: Math.round(s.size * s.ratio),
      ...(s.em === undefined ? null : { letterSpacing: px(s.size * s.em) }),
      ...(s.uppercase ? { textTransform: 'uppercase' as const } : null),
    };
  }
  return out;
}

export const type = toType(typeSpec, fonts) as Record<TypeRole, TextStyle>;
