// Types only, so `IconName` covers every Tabler name and bundles none.
import type * as Tabler from '@tabler/icons-react-native';
import type { ComponentType } from 'react';
import { EXPORTS, FALLBACK } from './glyph-source';
import { KIT_GLYPHS } from './kit-glyphs';

type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

type IsUpper<C extends string> = C extends Lowercase<C> ? false : true;

// The same two boundaries as `slugOf`: before a capital after a small letter or a digit, and
// before a digit after a letter (`Badge4k` is `badge-4k`).
type NeedsDash<Prev extends string, C extends string> = Prev extends ''
  ? false
  : IsUpper<C> extends true
    ? IsUpper<Prev> extends true
      ? false
      : true
    : C extends Digit
      ? Prev extends Digit
        ? false
        : true
      : false;

// Tail-recursive: TypeScript allows about 1000 tail calls and far fewer nested instantiations.
type Kebab<
  S extends string,
  Prev extends string = '',
  Acc extends string = '',
> = S extends `${infer C}${infer Rest}`
  ? Kebab<Rest, C, `${Acc}${NeedsDash<Prev, C> extends true ? '-' : ''}${Lowercase<C>}`>
  : Acc;

type IconExportOf<Library, Own> = Extract<keyof Library | keyof Own, `Icon${string}`>;

type IconExport = IconExportOf<typeof Tabler, typeof KIT_GLYPHS>;

// The two Tabler packages name the outline weight differently, so it goes through `STROKE_PROP`.
// `style` is loose for the same reason.
type Glyph = ComponentType<{
  size?: number;
  color?: string;
  opacity?: number | string;
  style?: object;
  className?: string;
}>;

/** Glyphs keyed by Tabler's own export name (`IconWaveSine`): a namespace of the
 * package, or any part of one. */
type GlyphExports = Readonly<Record<string, unknown>>;

/** Every glyph name the kit can draw, in the design's own spelling. Strict:
 * a typo fails to compile; a name from data crosses in through `hasGlyph`. */
type IconName = IconExport extends `Icon${infer Rest}` ? Kebab<Rest> : never;

function exportName(slug: string): string {
  let out = 'Icon';
  for (const word of slug.split('-')) {
    out += word.charAt(0).toUpperCase() + word.slice(1);
  }
  return out;
}

/** Two boundaries: lower-to-upper, and letter-to-digit (`IconVolume2` -> `volume-2`).
 * A digit followed by a letter stays joined (`IconBadge4k`). */
function slugOf(name: string): string {
  return name
    .slice('Icon'.length)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .toLowerCase();
}

const slugsOf = (exports: GlyphExports) =>
  Object.freeze(
    Object.keys(exports)
      .filter((key) => key.startsWith('Icon') && key !== 'IconProps')
      .map(slugOf)
      .sort((a, b) => (a < b ? -1 : 1)) as IconName[],
  );

const isGlyph = (found: Glyph | undefined): found is Glyph =>
  typeof found === 'function' || (found != null && typeof found === 'object');

/** A set resolves a name the first time it is drawn, and lists its names the first time a gallery asks. */
function createGlyphSet(exports: GlyphExports) {
  const glyphs = exports as Readonly<Record<string, Glyph | undefined>>;
  const drawn = new Map<string, Glyph>();
  let names: readonly IconName[] | undefined;
  const resolve = (name: string): Glyph => {
    const found = glyphs[exportName(name)];
    const glyph = isGlyph(found) ? found : FALLBACK;
    drawn.set(name, glyph);
    return glyph;
  };
  return Object.freeze({
    glyphFor: (name: string): Glyph => drawn.get(name) ?? resolve(name),
    hasGlyph: (name: string): name is IconName => Boolean(glyphs[exportName(name)]),
    iconNames: (): readonly IconName[] => {
      names ??= slugsOf(exports);
      return names;
    },
  });
}

const RAW: GlyphExports = { ...EXPORTS, ...KIT_GLYPHS };
const BUILTIN_GLYPHS = createGlyphSet(RAW);
const { glyphFor, hasGlyph, iconNames } = BUILTIN_GLYPHS;

export type { Glyph, GlyphExports, IconName };
export {
  BUILTIN_GLYPHS,
  createGlyphSet,
  exportName,
  FALLBACK,
  glyphFor,
  hasGlyph,
  iconNames,
  RAW,
  slugOf,
};
