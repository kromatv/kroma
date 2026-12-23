import { z } from 'zod';
import {
  clampPct,
  DEFAULT_SUB_APPEARANCE,
  MIN_TEXT_OPACITY,
  SUB_COLORS,
  SUB_EDGES,
  SUB_FONTS,
  SUB_SIZES,
  type SubEdge,
  type SubFont,
  type SubtitleAppearance,
} from './subtitle-appearance';

const RETIRED_EDGES = new Map<string, SubEdge>([
  ['box', 'none'],
  ['outline', 'uniform'],
]);

const RETIRED_FONTS = new Map<string, SubFont>([
  ['sans', 'propSans'],
  ['serif', 'propSerif'],
  ['mono', 'monoSans'],
]);

/** Retired brand palette, mapped onto its nearest CEA-708 neighbour: an
 * unmapped swatch would fall outside `SUB_COLORS` and become unselectable. */
const RETIRED_COLORS = new Map<string, string>([
  ['#F5E050', '#FFFF00'],
  ['#6FA8FF', '#00FFFF'],
  ['#F4B642', '#FFFF00'],
  ['#F58CC0', '#FF00FF'],
]);

const BOX_OPACITY = 75;

const choice = <V extends string>(
  options: readonly V[],
  fallback: V,
  retired: ReadonlyMap<string, V> = new Map(),
) =>
  z
    .string()
    .transform((name) => retired.get(name) ?? name)
    .pipe(z.enum(options))
    .catch(fallback);

const colour = (fallback: string) => choice<string>(SUB_COLORS, fallback, RETIRED_COLORS);

const percentage = z.number().transform(clampPct);

const { size, color, edge, font, opacity, bgColor, bgOpacity, windowColor, windowOpacity } =
  DEFAULT_SUB_APPEARANCE;

const storedAppearance = z
  .object({
    size: choice(SUB_SIZES, size),
    color: colour(color),
    edge: choice(SUB_EDGES, edge, RETIRED_EDGES),
    font: choice(SUB_FONTS, font, RETIRED_FONTS),
    opacity: percentage.transform((pct) => Math.max(MIN_TEXT_OPACITY, pct)).catch(opacity),
    bgColor: colour(bgColor),
    windowColor: colour(windowColor),
    windowOpacity: percentage.catch(windowOpacity),
  })
  .catch(DEFAULT_SUB_APPEARANCE);

const boxed = z.object({ edge: z.literal('box'), bgOpacity: percentage.catch(BOX_OPACITY) });
const layered = z.object({ bgColor: z.string().max(32), bgOpacity: percentage.catch(bgOpacity) });

// `bgColor` marks the new model; on an old value `bgOpacity` is only real when
// the edge was the box that used it. Reading it unconditionally would hand a
// background to someone who chose a plain drop shadow.
const storedBackground = z.union([boxed, layered]).catch({ bgColor, bgOpacity });

/** Bring a stored choice onto the current model, mapping retired option names
 * (`outline` → `uniform`, `box` → `none` edge + background) so a viewer's old
 * choice isn't silently lost. A damaged field falls back on its own. */
export function migrateAppearance(raw: unknown): SubtitleAppearance {
  return {
    ...storedAppearance.parse(raw),
    bgOpacity: storedBackground.parse(raw).bgOpacity,
  };
}
