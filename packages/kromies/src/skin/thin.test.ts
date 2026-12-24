import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { aboutToDraw, rendererOf, type Seen } from './drawing.fixture';
import { BENT, groomed, PLAIN } from './groom';
import { HEIGHT } from './pixel';
import { plushOf } from './plush';
import { thin } from './thin';

const PLANTED = 1000;

/** Draws a Kromie this many metres from the camera, and says what of its hairs was asked for. */
function drawn(seen: Seen, renderer = rendererOf(1000)) {
  const body = new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute([0, 1, 0, 1, 1, 0, 0, 2, 0], 3))
    .setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const hairs = new Mesh(groomed(body, PLANTED), plushOf('coco', 1).fur);
  thin(hairs);
  aboutToDraw(hairs, seen, renderer);
  const { instanceCount, drawRange } = hairs.geometry;
  return { count: instanceCount, shape: drawRange };
}

describe('thin', () => {
  it('draws every hair, bent, on a Kromie seen up close', () => {
    expect(drawn({ away: 1 })).toEqual({ count: PLANTED, shape: BENT });
  });

  it('draws a part of them, and plain ones, on one far away', () => {
    const { count, shape } = drawn({ away: 8 });

    expect(count).toBeLessThan(PLANTED / 8);
    expect(count).toBeGreaterThan(PLANTED / 20);
    expect(shape).toEqual(PLAIN);
  });

  it('draws a quarter of them on a picture half as tall', () => {
    const [near, far] = [4, 8].map((away) => drawn({ away }).count);

    expect(far).toBe(Math.ceil((near ?? 0) / 4));
  });

  it('draws bent hairs again on a Kromie that is as much larger as it is far', () => {
    expect(drawn({ away: 8, size: 8 }).shape).toEqual(BENT);
  });

  it('draws fewer where it is seen in the floor, which is a smaller picture', () => {
    const { count } = drawn({ away: 2 }, rendererOf(1000, { height: 200 }));

    expect(count).toBeLessThan(drawn({ away: 2 }).count);
    expect(HEIGHT.value).toBe(1000);
  });
});
