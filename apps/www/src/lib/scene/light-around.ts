import { Color, ShaderMaterial, Uniform } from 'three';
import { airOf } from '#site/lib/scene/shaders';

const NAMES = /* glsl */ `
uniform vec3 uColors[6];
uniform float uTurn;
uniform float uStrength;
vec3 colorAt(float turn) {
  vec3 color = vec3(0.0);
  float all = 0.0;
  for (int one = 0; one < 6; one++) {
    float away = abs(fract(turn - (float(one) + 0.5) / 6.0 + 0.5) - 0.5);
    float share = exp(-70.0 * away * away);
    color += share * uColors[one];
    all += share;
  }
  return color / all;
}`;

const LIGHT = /* glsl */ `
  float far = length(vAt);
  float turn = atan(vAt.x, vAt.y) / 6.2831853 + uTurn;
  vec3 middle = (uColors[0] + uColors[1] + uColors[2] + uColors[3] + uColors[4] + uColors[5]) / 6.0;
  vec3 color = mix(middle, colorAt(turn), smoothstep(0.0, 0.35, far));
  vec3 light = uStrength * exp(-3.8 * far) * (1.0 - smoothstep(0.35, 1.0, far)) * color;`;

/** The air above the floor around a thing that gives six colours, in a circle from its top to the
 *  right. */
export class LightAround extends ShaderMaterial {
  private readonly turn = new Uniform(0);
  private readonly strength = new Uniform(1);

  constructor(colors: readonly string[]) {
    super(airOf({ at: '2.0 * uv - 1.0', names: NAMES, light: LIGHT }));
    this.uniforms = {
      uColors: new Uniform(colors.map((color) => new Color(color))),
      uTurn: this.turn,
      uStrength: this.strength,
    };
  }

  /** `turn` is how far the colours are turned, in rounds. */
  shine(strength: number, turn: number): void {
    this.strength.value = strength;
    this.turn.value = turn;
  }
}
