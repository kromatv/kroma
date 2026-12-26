import { BLACK, type LinearRgb } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { glowScene } from './glow-bands';
import { GLOW_ZONES, type GlowLayout, glowLayout, paintGlow } from './glow-paint';

const FULL = { x: 0, y: 0, w: 1, h: 1 };
const SCENE = glowScene({ width: 900, height: 1600 }, 16 / 9, FULL);
const [TOP, BOTTOM] = SCENE.bands;

function layoutOf(band = TOP): GlowLayout {
  if (!band) {
    throw new Error('no band');
  }
  return glowLayout(band, SCENE.picture);
}

function painted(layout: GlowLayout, colors: readonly LinearRgb[]) {
  const pixels = new Uint8ClampedArray(layout.columns * layout.rows * 4);
  paintGlow(layout, colors, pixels);
  const at = (column: number, row: number) =>
    Array.from(
      pixels.slice((row * layout.columns + column) * 4, (row * layout.columns + column) * 4 + 4),
    );
  return { pixels, at };
}

const edgeColors = (top: LinearRgb, bottom: LinearRgb) =>
  GLOW_ZONES.map((zone, i) => {
    if (zone.edge === 'top') {
      return i < 4 ? top : bottom;
    }
    return BLACK;
  });

const along = (edge: string) => GLOW_ZONES.flatMap((zone, i) => (zone.edge === edge ? [i] : []));

describe('glowLayout', () => {
  it('sizes a band in texels of about sixteen of its units, at most sixty-four', () => {
    expect(layoutOf()).toMatchObject({ columns: 56, rows: 34 });
    expect(
      glowLayout(
        { edge: 'left', box: { left: 0, top: 0, width: 4000, height: 10 } },
        SCENE.picture,
      ),
    ).toMatchObject({ columns: 64, rows: 2 });
  });

  it('lights a band from the zones of its own edge only', () => {
    expect(layoutOf().zones).toEqual(along('top'));
    expect(layoutOf(BOTTOM).zones).toEqual(along('bottom'));
    expect(along('top')).toHaveLength(16);
  });
});

describe('paintGlow', () => {
  it('is brightest against the picture and fades away from it', () => {
    const layout = layoutOf();
    const { at } = painted(
      layout,
      GLOW_ZONES.map(() => [1, 1, 1]),
    );

    const near = at(28, layout.rows - 1)[0] ?? 0;
    const far = at(28, 0)[0] ?? 0;

    expect(near).toBeGreaterThan(200);
    expect(far).toBeLessThan(near / 3);
  });

  it('lights the two sides of a narrow picture alike, each from its own edge', () => {
    const { bands, picture } = glowScene({ width: 1600, height: 900 }, 1, FULL);
    const white = GLOW_ZONES.map((): LinearRgb => [1, 1, 1]);

    const [left, right] = bands.map((band) => {
      const layout = glowLayout(band, picture);
      const { at } = painted(layout, white);
      return [at(0, 5), at(layout.columns - 1, 5)];
    });

    expect(left).toEqual([...(right ?? [])].reverse());
    expect(left?.[1]).not.toEqual(left?.[0]);
  });

  it('keeps each side of the picture in its own colour', () => {
    const layout = layoutOf();
    const { at } = painted(layout, edgeColors([1, 0, 0], [0, 0, 1]));

    const [leftRed = 0, , leftBlue = 0] = at(2, layout.rows - 1);
    const [rightRed = 0, , rightBlue = 0] = at(layout.columns - 3, layout.rows - 1);

    expect(leftRed).toBeGreaterThan(leftBlue);
    expect(rightBlue).toBeGreaterThan(rightRed);
  });

  it('paints opaque black where the picture is black', () => {
    const { pixels } = painted(
      layoutOf(),
      GLOW_ZONES.map(() => BLACK),
    );

    expect(pixels.every((value, i) => value === (i % 4 === 3 ? 255 : 0))).toBe(true);
  });

  it('paints a zone it has no colour for black', () => {
    const { at } = painted(layoutOf(), []);

    expect(at(28, layoutOf().rows - 1)).toEqual([0, 0, 0, 255]);
  });

  it('paints a texel past the weights it was laid out with black', () => {
    const layout = { ...layoutOf(), weights: new Float32Array(0) };

    const { at } = painted(
      layout,
      GLOW_ZONES.map(() => [1, 1, 1]),
    );

    expect(at(0, 0)).toEqual([0, 0, 0, 255]);
  });
});
