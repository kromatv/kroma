import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { aboutToDraw, rendererOf, type Seen } from './drawing.fixture';
import { finest, lighten } from './levels';

const NEAR = { start: 0, count: 300, error: 0.0002 };
const MIDDLE = { start: 300, count: 90, error: 0.002 };
const FAR = { start: 390, count: 30, error: 0.008 };

/** What is asked of the graphics card for a level. */
const rangeOf = ({ start, count }: Pick<typeof NEAR, 'start' | 'count'>) => ({ start, count });

function hatOf(levels?: (typeof NEAR)[]) {
  const geometry = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute(new Float32Array(36), 3),
  );
  geometry.userData = levels ? { levels } : {};
  return new Mesh(geometry, new MeshStandardMaterial());
}

/** Draws a hat this many metres from the camera, and says which of its corners were asked for. */
function drawn(seen: Seen, renderer = rendererOf(1000)) {
  const hat = hatOf([NEAR, MIDDLE, FAR]);
  lighten(hat);
  aboutToDraw(hat, seen, renderer);
  return hat.geometry.drawRange;
}

describe('lighten', () => {
  it('draws the finest mesh before the size on the screen is known', () => {
    const hat = hatOf([NEAR, MIDDLE, FAR]);

    lighten(hat);

    expect(hat.geometry.drawRange).toEqual(rangeOf(NEAR));
  });

  it.each([
    ['the finest mesh up close', 1, NEAR],
    ['a lighter one across the room', 8, MIDDLE],
    ['the lightest one far away', 32, FAR],
  ])('draws %s', (_, away, level) => {
    expect(drawn({ away })).toEqual(rangeOf(level));
  });

  it('draws the finest mesh where even that one could be seen to be off', () => {
    expect(drawn({ away: 0.1 })).toEqual(rangeOf(NEAR));
  });

  it('draws a finer mesh of a hat that is as much larger as it is far', () => {
    expect(drawn({ away: 8, size: 8 })).toEqual(rangeOf(NEAR));
  });

  it('draws a lighter one where it is seen in the floor, which is a smaller picture', () => {
    expect(drawn({ away: 2 }, rendererOf(1000, { height: 200 }))).toEqual(rangeOf(MIDDLE));
  });
});

describe('finest', () => {
  it('is the first mesh that a model holds', () => {
    expect(finest(hatOf([MIDDLE, FAR]).geometry)).toBe(MIDDLE);
  });

  it('is all of a mesh that holds no other', () => {
    expect(finest(hatOf().geometry)).toEqual({ start: 0, count: 12 });
  });

  it('counts the corners that are used more than once', () => {
    const { geometry } = hatOf();
    geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6]);

    expect(finest(geometry)).toEqual({ start: 0, count: 15 });
  });

  it('is nothing of a mesh without corners', () => {
    expect(finest(new BufferGeometry())).toEqual({ start: 0, count: 0 });
  });
});
