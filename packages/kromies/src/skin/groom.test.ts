import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { BENT, groomed, PLAIN } from './groom';

/** One face high above the ground. */
function patch() {
  const corners = [0, 1, 0, 1, 1, 0, 0, 2, 0];
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(corners, 3))
    .setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
}

function carried(body: BufferGeometry) {
  const bones = [4, 5, 6, 7, 4, 5, 6, 7, 4, 5, 6, 7];
  const weights = [0.4, 0.3, 0.2, 0.1, 0.4, 0.3, 0.2, 0.1, 0.4, 0.3, 0.2, 0.1];
  return body
    .setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4))
    .setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
}

describe('groomed', () => {
  it('plants as many hairs as asked, on the body', () => {
    const hairs = groomed(patch(), 40);

    const { array } = hairs.getAttribute('root');
    const high = Array.from(array).filter((_, index) => index % 3 === 1);

    expect(hairs.instanceCount).toBe(40);
    expect(high).toHaveLength(40);
    expect(Math.min(...high)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...high)).toBeLessThanOrEqual(2);
  });

  it('combs them down', () => {
    const lean = groomed(patch(), 400).getAttribute('lean');

    const down = Array.from({ length: lean.count }, (_, hair) => lean.getY(hair));

    expect(down.reduce((sum, one) => sum + one, 0) / down.length).toBeLessThan(0);
  });

  it('takes no more room than its body', () => {
    const { boundingBox } = groomed(patch(), 5);

    expect(boundingBox?.min.toArray()).toEqual([0, 1, 0]);
    expect(boundingBox?.max.toArray()).toEqual([1, 2, 0]);
  });

  it('is planted once for every Kromie that wears as many', () => {
    const body = patch();

    expect(groomed(body, 12)).toBe(groomed(body, 12));
    expect(groomed(body, 12)).not.toBe(groomed(body, 13));
  });

  it('lets a hair follow the bones that carry its root', () => {
    const hairs = groomed(carried(patch()), 3);

    const [bones, weights] = [hairs.getAttribute('skinIndex'), hairs.getAttribute('skinWeight')];
    const slots = [0, 1, 2, 3];
    expect(slots.map((slot) => bones.getComponent(0, slot))).toEqual([4, 5, 6, 7]);
    expect(slots.map((slot) => weights.getComponent(0, slot))).toEqual(
      [0.4, 0.3, 0.2, 0.1].map((weight) => expect.closeTo(weight, 1)),
    );
  });

  it('gives a hair the zone of the skin under it', () => {
    const zones = new Float32BufferAttribute([1, 0.5, 1, 1, 0.5, 1, 1, 0.5, 1], 3);

    const hairs = groomed(patch().setAttribute('color', zones), 2);

    const zone = hairs.getAttribute('zone');
    expect([zone.getX(0), zone.getY(0), zone.getZ(0)]).toEqual([1, expect.closeTo(0.5, 1), 1]);
  });

  it('has hairs that bend, and plain ones of a single face for a Kromie far away', () => {
    const { index } = groomed(patch(), 2);

    const corners = Array.from(index?.array ?? []);

    expect(new Set(corners.slice(BENT.start, BENT.start + BENT.count)).size).toBe(4);
    expect(corners.slice(PLAIN.start)).toEqual([4, 5, 6]);
  });
});
