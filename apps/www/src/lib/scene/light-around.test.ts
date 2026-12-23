import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { LightAround } from './light-around';
import { LightOfOne } from './light-of-one';

describe('LightAround', () => {
  it('shines in the colours it is given, as strong and as far around as asked', () => {
    const air = new LightAround(['#ff0000', '#00ff00']);

    air.shine(0.4, 0.25);

    expect(air.uniforms).toMatchObject({
      uColors: { value: [new Color('#ff0000'), new Color('#00ff00')] },
      uStrength: { value: 0.4 },
      uTurn: { value: 0.25 },
    });
  });
});

describe('LightOfOne', () => {
  it('starts as strong as asked, and changes', () => {
    const air = new LightOfOne('#6366f1', 0.5);
    expect(air.uniforms.uStrength?.value).toBe(0.5);

    air.shine(0.2);

    expect(air.uniforms.uStrength?.value).toBe(0.2);
    expect(air.uniforms.uColor?.value).toEqual(new Color('#6366f1'));
  });
});
