import { type IUniform, MeshStandardMaterial } from 'three';
import { BEHIND } from './behind';
import { SHADED } from './hair.glsl';
import { THROUGH } from './through';

const PLACE = /* glsl */ `
#include <begin_vertex>
float pad = 1.0 - smoothstep(0.003, 0.014, position.y);
vDye = 1.02 * shaded(dye(position, color.x), mix(color.y, 0.96, pad));
vRest = position;
vBare = max(pad, 1.0 - color.z);
`;

/** Short dense hairs that nobody could draw one by one: streaks that hang down the body. From far
 *  away they are larger and fainter, so that none is smaller than a pixel. */
const UNDERCOAT = /* glsl */ `
varying vec3 vRest;
varying float vBare;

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
  float deep = 0.27 * exp(-0.9 * coarser);
  return mix(dye, vec3(1.0), 0.04 * seen) * mix(1.0 - 1.35 * deep, 1.02 + 0.45 * deep, smoothstep(0.12, 0.88, seen));
}
`;

/** The lamps behind it reach it between the hairs. */
const RIM = /* glsl */ `
outgoingLight += (0.6 * diffuseColor.rgb + 0.3) * 1.7 * (1.0 - vBare) * behind(normal, normalize(vViewPosition));
#include <opaque_fragment>
`;

/** What is under the fur, in the colours of the fur. */
export class SkinMaterial extends MeshStandardMaterial {
  readonly #uniforms: Record<string, IUniform>;
  readonly #dye: string;

  constructor(uniforms: Record<string, IUniform>, dye: string) {
    super({ roughness: 1 });
    this.#uniforms = uniforms;
    this.#dye = dye;
  }

  override onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    Object.assign(shader.uniforms, this.#uniforms);
    shader.vertexShader =
      `attribute vec4 color;\nvarying vec3 vDye;\nvarying vec3 vRest;\nvarying float vBare;\n${SHADED}${this.#dye}${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        PLACE,
      );
    shader.fragmentShader = `varying vec3 vDye;\n${BEHIND}${UNDERCOAT}${shader.fragmentShader}`
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(undercoat(vDye), vDye, vBare);')
      .replace('#include <lights_physical_pars_fragment>', THROUGH)
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <opaque_fragment>', RIM);
  };

  override customProgramCacheKey(): string {
    return 'kromie-skin';
  }
}
