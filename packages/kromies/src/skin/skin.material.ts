import { MeshStandardMaterial } from 'three';
import { BEHIND } from './behind';
import type { Fur } from './fur.material';
import { SHADED } from './hair.glsl';
import { HEIGHT } from './pixel';
import { THROUGH } from './through';

const DECLARED = /* glsl */ `
attribute vec4 color;
uniform float uFur;
uniform float uWide;
uniform float uHeight;
`;

/** Where the hairs are few and as short as a pixel, the skin comes halfway to their ends. */
const PLACE = /* glsl */ `
#include <begin_vertex>
float pad = 1.0 - smoothstep(0.003, 0.014, position.y);
vRest = position;
vZone = color.x;
vLit = mix(color.y, 0.96, pad);
vBare = max(pad, 1.0 - color.z);
float pixel = -(modelViewMatrix * vec4(position, 1.0)).z * 2.0 / (projectionMatrix[1][1] * uHeight);
vFar = smoothstep(1.5, 5.0, pixel / uWide);
transformed += normal * uFur * 0.5 * mix(0.25, 1.0, color.z) * (1.0 - pad) * vFar;
`;

const VARYINGS = /* glsl */ `
varying vec3 vRest;
varying float vZone;
varying float vLit;
varying float vBare;
varying float vFar;
`;

/** Short dense hairs that nobody could draw one by one: streaks that hang down the body. From far
 *  away they are larger and fainter, so that none is smaller than a pixel. */
const UNDERCOAT = /* glsl */ `
float chance(vec3 cell) {
  vec3 mixed = fract(cell * 0.1031);
  mixed += dot(mixed, mixed.zyx + 31.32);
  return fract((mixed.x + mixed.y) * mixed.z);
}

float strands(vec3 at) {
  vec3 cell = floor(at);
  vec3 way = smoothstep(0.0, 1.0, at - cell);
  vec4 low = vec4(chance(cell), chance(cell + vec3(1, 0, 0)), chance(cell + vec3(0, 1, 0)), chance(cell + vec3(1, 1, 0)));
  cell.z += 1.0;
  vec4 high = vec4(chance(cell), chance(cell + vec3(1, 0, 0)), chance(cell + vec3(0, 1, 0)), chance(cell + vec3(1, 1, 0)));
  vec4 along = mix(low, high, way.z);
  vec2 across = mix(along.xz, along.yw, way.x);
  return mix(across.x, across.y, way.y);
}

vec3 undercoat(vec3 dye) {
  vec3 at = vRest * vec3(780.0, 210.0, 780.0);
  at.xz += 1.6 * sin(vRest.yy * 160.0 + vRest.zx * 90.0);
  float coarser = max(0.0, log2(length(fwidth(at.xz)) / 0.5));
  float scale = exp2(-floor(coarser));
  float seen = mix(strands(at * scale), strands(0.5 * at * scale + 7.3), fract(coarser));
  float deep = 0.27 * exp(-0.4 * coarser);
  return mix(dye, vec3(1.0), mix(0.04, 0.12, vFar) * seen) * mix(1.0 - 1.35 * deep, 1.02 + 0.45 * deep, smoothstep(0.12, 0.88, seen));
}
`;

const COLORED = /* glsl */ `
vec3 dyed = 1.02 * shaded(dye(vRest, vZone), vLit);
diffuseColor.rgb = mix(undercoat(dyed), dyed, vBare);
`;

/** The lamps behind it reach it between the hairs, and from far away it stands for them. */
const RIM = /* glsl */ `
outgoingLight = totalDiffuse + (0.6 * diffuseColor.rgb + 0.3) * mix(1.7, 3.4, vFar) * (1.0 - vBare) * behind(normal, normalize(vViewPosition));
#include <opaque_fragment>
`;

/** What is under the fur, in the colours of the fur. */
export class SkinMaterial extends MeshStandardMaterial {
  readonly #fur: Fur;

  constructor(fur: Fur) {
    super({ roughness: 1 });
    this.#fur = fur;
  }

  override onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    const { uniforms, length, wide, dye } = this.#fur;
    Object.assign(shader.uniforms, uniforms, {
      uFur: { value: length },
      uWide: { value: wide },
      uHeight: HEIGHT,
    });
    shader.vertexShader = `${DECLARED}${VARYINGS}${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      PLACE,
    );
    shader.fragmentShader =
      `${VARYINGS}${SHADED}${dye}${BEHIND}${UNDERCOAT}${shader.fragmentShader}`
        .replace('#include <color_fragment>', COLORED)
        .replace('#include <lights_physical_pars_fragment>', THROUGH)
        .replace('#include <lights_fragment_maps>', '')
        .replace('#include <opaque_fragment>', RIM);
  };

  override customProgramCacheKey(): string {
    return `kromie-skin-${this.#fur.name}`;
  }
}
