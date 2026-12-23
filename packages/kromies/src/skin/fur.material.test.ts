import { OneFactor, OneMinusSrcAlphaFactor } from 'three';
import { describe, expect, it } from 'vitest';
import { PlushMaterial } from './plush.material';

describe('FurMaterial', () => {
  it('lets nothing of the page through what a fibre covers', () => {
    const { blendSrcAlpha, blendDstAlpha } = new PlushMaterial('coco');

    expect([blendSrcAlpha, blendDstAlpha]).toEqual([OneFactor, OneMinusSrcAlphaFactor]);
  });
});
