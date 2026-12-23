import { Color, ShaderMaterial, Uniform } from 'three';
import { airOf } from '#site/lib/scene/shaders';

const NAMES = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;`;

const LIGHT = /* glsl */ `
  float far = length(vAt);
  vec3 light = uStrength * exp(-4.2 * far) * (1.0 - smoothstep(0.4, 1.0, far)) * uColor;`;

/** The air above the floor around one lamp. */
export class LightOfOne extends ShaderMaterial {
  private readonly strength: Uniform<number>;

  constructor(color: string, strength = 1) {
    super(airOf({ at: '2.0 * uv - 1.0', names: NAMES, light: LIGHT }));
    this.strength = new Uniform(strength);
    this.uniforms = { uColor: new Uniform(new Color(color)), uStrength: this.strength };
  }

  shine(strength: number): void {
    this.strength.value = strength;
  }
}
