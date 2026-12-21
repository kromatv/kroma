/** The reactions the kit can draw. */
export type ReactionFaceKind = 'heart' | 'laugh' | 'wow' | 'sad' | 'fire' | 'star';

/** A gradient a shape fills with, by its `id` within one face. */
export interface ArtGradient {
  id: string;
  type: 'linear' | 'radial';
  stops: readonly (readonly [offset: number, color: string])[];
}

/** What a shape is filled with: a colour, or one of its face's gradients. */
export type ArtPaint = string | { gradient: string };

/** One shape of a face. */
export type ArtShape =
  | { shape: 'path'; d: string; fill?: ArtPaint; stroke?: string; width?: number }
  | { shape: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: ArtPaint };

/** A face: its gradients and its shapes, back to front. */
export interface ReactionArt {
  gradients: readonly ArtGradient[];
  shapes: readonly ArtShape[];
}

const INK = '#4A2C12';
const TEAR = '#59B7F2';
const TEAR_LIGHT = '#C4E8FF';
const TONGUE = '#F0636F';
const TEETH = '#FFFFFF';

const SKIN: ArtGradient = {
  id: 'skin',
  type: 'radial',
  stops: [
    [0, '#FFEA94'],
    [0.55, '#FFCB3D'],
    [1, '#F2A01E'],
  ],
};

const HEAD: ArtShape = {
  shape: 'ellipse',
  cx: 32,
  cy: 32,
  rx: 29,
  ry: 29,
  fill: { gradient: 'skin' },
};

const line = (d: string, width = 3.6): ArtShape => ({ shape: 'path', d, stroke: INK, width });

const face = (...shapes: ArtShape[]): ReactionArt => ({
  gradients: [SKIN],
  shapes: [HEAD, ...shapes],
});

const tear = (x: number, y: number): ArtShape[] => [
  { shape: 'path', d: `M${x} ${y} q-5 8 0 11 q5 -3 0 -11 Z`, fill: TEAR },
  { shape: 'ellipse', cx: x - 1.2, cy: y + 6.5, rx: 1.1, ry: 1.8, fill: TEAR_LIGHT },
];

/** How each reaction is drawn, on a 64 by 64 board. Artwork, like the wheel's
 *  palette: it keeps its colours under every theme. */
export const REACTION_ART: Readonly<Record<ReactionFaceKind, ReactionArt>> = {
  heart: {
    gradients: [
      {
        id: 'red',
        type: 'linear',
        stops: [
          [0, '#FF7D90'],
          [1, '#E21F3C'],
        ],
      },
    ],
    shapes: [
      {
        shape: 'path',
        d: 'M32 57 C11 43 3 31 7 19 C10 9 23 6 32 16 C41 6 54 9 57 19 C61 31 53 43 32 57 Z',
        fill: { gradient: 'red' },
      },
      { shape: 'ellipse', cx: 19, cy: 20, rx: 5.5, ry: 3.4, fill: '#FFC6CF' },
    ],
  },
  laugh: face(
    line('M15 27 Q20.5 19 26 27'),
    line('M38 27 Q43.5 19 49 27'),
    { shape: 'path', d: 'M14 35 Q32 62 50 35 Z', fill: INK },
    { shape: 'path', d: 'M17 36 Q32 41 47 36 L45.6 39.6 Q32 44 18.4 39.6 Z', fill: TEETH },
    { shape: 'path', d: 'M23 49 Q32 44 41 49 Q32 56 23 49 Z', fill: TONGUE },
    ...tear(9, 29),
    ...tear(55, 29),
  ),
  wow: face(
    line('M14 17 Q20 11 26 15', 3.2),
    line('M38 15 Q44 11 50 17', 3.2),
    { shape: 'ellipse', cx: 21, cy: 27, rx: 3.6, ry: 5, fill: INK },
    { shape: 'ellipse', cx: 43, cy: 27, rx: 3.6, ry: 5, fill: INK },
    { shape: 'ellipse', cx: 32, cy: 46, rx: 7, ry: 9, fill: INK },
  ),
  sad: face(
    line('M14 22 Q20 21 26 16', 3.2),
    line('M38 16 Q44 21 50 22', 3.2),
    { shape: 'ellipse', cx: 21, cy: 30, rx: 3.2, ry: 4.2, fill: INK },
    { shape: 'ellipse', cx: 43, cy: 30, rx: 3.2, ry: 4.2, fill: INK },
    line('M22 49 Q32 40 42 49'),
    ...tear(19, 37),
  ),
  fire: {
    gradients: [
      {
        id: 'flame',
        type: 'linear',
        stops: [
          [0, '#FFC54D'],
          [1, '#EE4A17'],
        ],
      },
    ],
    shapes: [
      {
        shape: 'path',
        d: 'M32 3 C37 16 49 22 49 38 C49 51 41 59 32 59 C23 59 15 51 15 38 C15 28 21 24 24 15 C28 21 29 25 30 28 C31 20 30 11 32 3 Z',
        fill: { gradient: 'flame' },
      },
      {
        shape: 'path',
        d: 'M32 29 C35 36 41 40 41 47 C41 53 37 57 32 57 C27 57 23 53 23 47 C23 42 27 39 29 34 C30 37 31 38 33 39 C33 35 32 32 32 29 Z',
        fill: '#FFE27A',
      },
      { shape: 'ellipse', cx: 32, cy: 50, rx: 4.5, ry: 5.5, fill: '#FFF6CC' },
    ],
  },
  star: {
    gradients: [
      {
        id: 'gold',
        type: 'linear',
        stops: [
          [0, '#FFE873'],
          [1, '#F4A60B'],
        ],
      },
    ],
    shapes: [
      {
        shape: 'path',
        d: 'M32 5 L39.3 23.9 L59.6 25 L43.9 37.9 L49 57.5 L32 46.5 L15 57.5 L20.1 37.9 L4.4 25 L24.7 23.9 Z',
        fill: { gradient: 'gold' },
      },
      { shape: 'ellipse', cx: 27, cy: 26, rx: 3.6, ry: 2.4, fill: '#FFF6C2' },
    ],
  },
};
