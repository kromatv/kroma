import { PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { layered } from './layers';

describe('layered', () => {
  it('slices the fur from the skin to the tips', () => {
    const body = new PlaneGeometry(1, 1);

    const layers = layered(body, 5);

    expect(Array.from(layers.getAttribute('layer').array)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(layers.getAttribute('layer').itemSize).toBe(1);
    expect(layers.instanceCount).toBe(5);
  });

  it('is made once for every Kromie that wears the body', () => {
    const body = new PlaneGeometry(1, 1);

    expect(layered(body, 5)).toBe(layered(body, 5));
  });
});
