import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { groomed } from './groom';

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
    const { array } = groomed(patch(), 400).getAttribute('lean');

    const down = Array.from(array).filter((_, index) => index % 3 === 1);

    expect(down.reduce((sum, lean) => sum + lean, 0) / down.length).toBeLessThan(0);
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

    const weights = Array.from(hairs.getAttribute('skinWeight').array);

    expect(Array.from(hairs.getAttribute('skinIndex').array).slice(0, 4)).toEqual([4, 5, 6, 7]);
    expect(weights.slice(0, 4).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1);
    expect(weights[0]).toBeCloseTo(0.4);
  });

  it('gives a hair the zone of the skin under it', () => {
    const zones = new Float32BufferAttribute([1, 0.5, 1, 1, 0.5, 1, 1, 0.5, 1], 3);

    const hairs = groomed(patch().setAttribute('color', zones), 2);

    const zone = Array.from(hairs.getAttribute('zone').array);
    expect(zone.slice(0, 3).map((share) => Number(share.toFixed(4)))).toEqual([1, 0.5, 1]);
  });
});
