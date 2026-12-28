import { ICON_MAX_BYTES } from '@kromatv/registry';
import { z } from 'zod';
import { OUTLINES } from './letters.gen';

/** The edge of the square an icon is drawn on. Every length of a design is in it. */
export const CANVAS = 512;

const Ink = z.string().regex(/^#[0-9A-F]{6}$/, 'a colour is written like #3F5EFB');

export const Stop = z.object({ ink: Ink, at: z.number().min(0).max(1) });
export type Stop = z.infer<typeof Stop>;

export const MAX_STOPS = 6;
const Stops = z.array(Stop).min(2).max(MAX_STOPS);

export const Ground = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('plain'), ink: Ink }),
  z.object({
    kind: z.literal('linear'),
    stops: Stops,
    angle: z.number().min(0).max(360),
  }),
  z.object({
    kind: z.literal('radial'),
    stops: Stops,
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    reach: z.number().min(0.05).max(1.5),
  }),
]);
export type Ground = z.infer<typeof Ground>;

const FACE = Object.keys(OUTLINES['700'] ?? {}).join('');

export const LetterWeight = z.enum(['500', '700', '900']);
export type LetterWeight = z.infer<typeof LetterWeight>;

/** One to three characters the drawn face has: letters without accents, digits
 *  and a few signs. */
export const Letters = z
  .string()
  .nonempty()
  .max(3)
  .refine((text) => Array.from(text).every((character) => FACE.includes(character)), {
    message: `letters are A to Z, digits and ${FACE.replaceAll(/[a-z0-9]/gi, '')}`,
  });

/** Something to draw on a plane of its own, whose `box` is the part it fills:
 *  left, top, width and height. `currentColor` in the markup takes the design's
 *  ink. */
export const Drawing = z.object({
  kind: z.literal('drawing'),
  name: z.string().nonempty().max(200),
  body: z.string().nonempty().max(ICON_MAX_BYTES),
  box: z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]),
});
export type Drawing = z.infer<typeof Drawing>;

const Monogram = z.object({ kind: z.literal('letters'), text: Letters, weight: LetterWeight });

export const Glyph = z.discriminatedUnion('kind', [Drawing, Monogram]);
export type Glyph = z.infer<typeof Glyph>;

const share = z.number().min(0).max(1);

/** Everything an icon is drawn from. `size` is the glyph's longest side as a
 *  share of the canvas, `x` and `y` how far its centre is from the canvas's, and
 *  an angle turns clockwise from the top, as in CSS. */
export const IconDesign = z.object({
  ground: Ground,
  glyph: Glyph,
  ink: Ink,
  size: z.number().min(0.05).max(1.5),
  x: z.number().min(-CANVAS).max(CANVAS),
  y: z.number().min(-CANVAS).max(CANVAS),
  turn: z.number().min(-180).max(180),
  shadow: share,
  gloss: share,
  grain: share,
  grainSize: z.number().min(0.2).max(3),
});
export type IconDesign = z.infer<typeof IconDesign>;

/** What a module without an icon starts from: the parcel `kroma create` writes. */
export const FIRST_DESIGN: IconDesign = {
  ground: {
    kind: 'linear',
    stops: [
      { ink: '#4A00E0', at: 0 },
      { ink: '#8E2DE2', at: 1 },
    ],
    angle: 45,
  },
  glyph: {
    kind: 'drawing',
    name: 'tabler:box',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    box: [0, 0, 24, 24],
  },
  ink: '#FFFFFF',
  size: 0.52,
  x: 0,
  y: 0,
  turn: 0,
  shadow: 0.35,
  gloss: 0.2,
  grain: 0,
  grainSize: 1,
};
