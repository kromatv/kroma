import { describe, expect, it } from 'vitest';
import { type Box, type HoleRect, type HoleShape, holeShape, moved, union } from './hole-shape';

type Edges = [left: number, top: number, right: number, bottom: number];

const box = (...[left, top, right, bottom]: Edges): Box => ({
  left,
  top,
  right,
  bottom,
});

const STAGE = box(0, 0, 1280, 800);
const WINDOW = { width: 1280, height: 800 };

describe('union', () => {
  it('wraps every box given', () => {
    expect(union([box(10, 20, 30, 40), box(100, 0, 200, 60)])).toEqual(box(10, 0, 200, 60));
  });

  it('skips empty boxes, and has nothing to wrap for none', () => {
    expect(union([box(5, 5, 5, 5), box(10, 10, 20, 20)])).toEqual(box(10, 10, 20, 20));
    expect(union([])).toBeNull();
  });
});

describe('holeShape', () => {
  it('reads a bare stage as the whole window', () => {
    expect(holeShape(STAGE, [], WINDOW)).toEqual({
      rect: { x: 0, y: 0, w: 1, h: 1 },
      covers: [],
    });
  });

  it('keeps the chrome as covers rather than shrinking the picture', () => {
    const shape = holeShape(STAGE, [box(0, 0, 1280, 80), box(0, 640, 1280, 800)], WINDOW);
    expect(shape?.rect).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    expect(shape?.covers).toEqual([
      { x: 0, y: 0, w: 1, h: 0.1 },
      { x: 0, y: 0.8, w: 1, h: 0.2 },
    ]);
  });

  it('keeps a cue band, and a cover floating in the middle', () => {
    const shape = holeShape(STAGE, [box(320, 700, 960, 760)], WINDOW);
    expect(shape?.covers).toEqual([{ x: 0.25, y: 0.875, w: 0.5, h: 0.075 }]);
  });

  it('drops a cover the picture does not reach', () => {
    expect(holeShape(box(0, 0, 640, 400), [box(700, 0, 800, 100)], WINDOW)?.covers).toEqual([]);
  });

  it('clips a cover to the picture it overlaps', () => {
    const shape = holeShape(box(0, 0, 640, 800), [box(320, 0, 1280, 80)], WINDOW);
    expect(shape?.covers).toEqual([{ x: 0.25, y: 0, w: 0.25, h: 0.1 }]);
  });

  it('clips a stage that hangs off the window', () => {
    expect(holeShape(box(-40, -40, 1320, 840), [], WINDOW)?.rect).toEqual({
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    });
  });

  it('drops a cover that has no area', () => {
    expect(holeShape(STAGE, [box(10, 10, 10, 90), box(10, 90, 50, 90)], WINDOW)?.covers).toEqual(
      [],
    );
  });

  it('keeps a picture as small as sixteen pixels a side', () => {
    expect(holeShape(box(0, 0, 16, 16), [], WINDOW)).not.toBeNull();
    expect(holeShape(box(0, 0, 15, 400), [], WINDOW)).toBeNull();
  });

  it('measures a sliver by its sides, wherever it sits', () => {
    expect(holeShape(box(100, 100, 110, 400), [], WINDOW)).toBeNull();
    expect(holeShape(box(100, 100, 400, 110), [], WINDOW)).toBeNull();
  });

  it('keeps a cover thinner than a pixel', () => {
    const thin = box(0, 0, 1, 0.5);

    expect(union([thin])).toEqual(thin);
    expect(holeShape(STAGE, [thin], WINDOW)?.covers).toHaveLength(1);
  });

  it('has no shape for a sliver, or an unmeasured window', () => {
    expect(holeShape(STAGE, [], { width: 1280, height: 0 })).toBeNull();
    expect(holeShape(box(0, 0, 1280, 8), [], WINDOW)).toBeNull();
    expect(holeShape(STAGE, [], { width: 0, height: 0 })).toBeNull();
  });
});

const shape = (h: number, covers: HoleRect[] = []): HoleShape => ({
  rect: { x: 0, y: 0, w: 1, h },
  covers,
});
const cover = (y: number, h: number): HoleRect => ({ x: 0, y, w: 1, h });

describe('moved', () => {
  it('is false for the same shape and true across null', () => {
    expect(moved(shape(1), shape(1))).toBe(false);
    expect(moved(shape(1), null)).toBe(true);
    expect(moved(null, null)).toBe(false);
  });

  it('ignores sub-pixel drift and catches a real move', () => {
    expect(moved(shape(1), shape(1 + 1e-6))).toBe(false);
    expect(moved(shape(1), shape(0.8))).toBe(true);
  });

  it.each<Partial<HoleRect>>([{ x: 0.1 }, { y: 0.1 }, { w: 0.9 }, { h: 0.9 }])(
    'catches a picture that differs only by %j',
    (change) => {
      const still = shape(1);

      expect(moved(still, { ...still, rect: { ...still.rect, ...change } })).toBe(true);
    },
  );

  it('reads a picture away from the corner as still, up to a step of 1/4096', () => {
    const rect = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
    const still = { rect, covers: [] };

    expect(moved(still, { rect: { ...rect }, covers: [] })).toBe(false);
    expect(moved(still, { rect: { ...rect, x: 0.25 + 1 / 4096 }, covers: [] })).toBe(false);
    expect(moved(still, { rect: { ...rect, x: 0.25 + 2 / 4096 }, covers: [] })).toBe(true);
  });

  it('catches a cover appearing, moving, or leaving', () => {
    expect(moved(shape(1), shape(1, [cover(0, 0.1)]))).toBe(true);
    expect(moved(shape(1, [cover(0, 0.1)]), shape(1, [cover(0, 0.2)]))).toBe(true);
    expect(moved(shape(1, [cover(0, 0.1)]), shape(1, [cover(0, 0.1)]))).toBe(false);
  });
});
