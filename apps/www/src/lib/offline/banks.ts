import { ShaderMaterial, type Texture } from 'three';
import { FAR_AWAY_GLSL, HEAVEN_GLSL } from '#site/lib/offline/outside';
import { TIME } from '#site/lib/scene/time';

/** One bank of clouds, which starts again at its end. All but `air` are in slopes. */
export interface Bank {
  /** Which of the four pictures it is. */
  of: number;
  /** From one end of its picture to the other. */
  wide: number;
  /** How far its foot is below the horizon. */
  below: number;
  /** How much of it goes past in a second. */
  speed: number;
  /** How much of the evening air is in front of it, from 0 to 1. */
  air: number;
}

/** What the windows show of the outside, to the left and to the right. */
export const ASIDE = 0.34;

const PICTURES = 4;
const TALL = 1 / 6;

const VERTEX = /* glsl */ `
${FAR_AWAY_GLSL}
uniform float uTime;
uniform vec4 uBank;
uniform float uOf;
varying vec2 vAt;
varying vec2 vTo;
void main() {
  vTo = vec2(position.x * ${(2 * ASIDE).toFixed(2)}, uv.y * uBank.x * ${TALL.toFixed(4)} - uBank.y);
  vAt = vec2((vTo.x + uTime * uBank.z) / uBank.x, (uv.y + ${PICTURES - 1}.0 - uOf) / ${PICTURES}.0);
  gl_Position = farAway(vTo);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uBanks;
uniform vec4 uBank;
varying vec2 vAt;
varying vec2 vTo;
${HEAVEN_GLSL}
void main() {
  vec4 cloud = texture2D(uBanks, vAt);
  float near = exp(-8.0 * abs(vTo.x - SUN.x));
  vec3 lit = cloud.rgb * mix(vec3(0.74, 0.6, 0.86), vec3(1.16, 0.92, 0.76), near);
  gl_FragColor = vec4(mix(lit, heaven(vec2(vTo.x, 0.0)), uBank.w), cloud.a);
  #include <colorspace_fragment>
}`;

export function bankMaterial(banks: Texture, bank: Bank): ShaderMaterial {
  const { of, wide, below, speed, air } = bank;
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uBanks: { value: banks },
      uBank: { value: [wide, below, speed, air] },
      uOf: { value: of },
      uTime: TIME,
    },
    transparent: true,
    depthWrite: false,
  });
}

/** The sea of clouds, the far banks first. The near ones go past the fastest. */
export const BANKS: readonly Bank[] = [
  { of: 0, wide: 0.11, below: 0.0085, speed: 0.0022, air: 0.62 },
  { of: 1, wide: 0.17, below: 0.0165, speed: 0.0038, air: 0.4 },
  { of: 2, wide: 0.26, below: 0.03, speed: 0.0065, air: 0.2 },
  { of: 3, wide: 0.38, below: 0.053, speed: 0.0115, air: 0.04 },
  { of: 1, wide: 0.5, below: 0.09, speed: 0.018, air: 0.02 },
  { of: 2, wide: 0.64, below: 0.132, speed: 0.027, air: 0 },
];
