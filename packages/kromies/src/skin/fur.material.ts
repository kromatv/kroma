import { DoubleSide, type IUniform, MeshStandardMaterial, ShaderChunk } from 'three';
import { BEHIND } from './behind';
import { GROW, LEAN, PAINT, RIM, SHADED, VARYINGS } from './hair.glsl';

/** What tells one fur from another. */
interface Fur {
  name: string;
  /** Metres. */
  length: number;
  /** Metres, from the middle of a hair to its side. */
  wide: number;
  uniforms: Record<string, IUniform>;
  /** GLSL that declares `vec3 dye(vec3 rest, float onRing)`. */
  dye: string;
}

/** Light goes through a hair, so what turns away from a lamp is not dark. */
const THROUGH = ShaderChunk.lights_physical_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float dotNL = saturate((dot(geometryNormal, directLight.direction) + 0.4) / 1.4);',
);

/** Pixels from the top of the picture to its bottom. */
export const HEIGHT = { value: 1000 };

/** The hairs of a body that `groomed` planted. */
export class FurMaterial extends MeshStandardMaterial {
  readonly #fur: Fur;

  constructor(fur: Fur) {
    super({ roughness: 0.82, side: DoubleSide });
    this.#fur = fur;
  }

  override onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    const { uniforms, length, wide, dye } = this.#fur;
    Object.assign(shader.uniforms, uniforms, {
      uFur: { value: length },
      uWide: { value: wide },
      uHeight: HEIGHT,
    });
    shader.vertexShader = `${GROW.declare}${SHADED}${dye}${shader.vertexShader}`
      .replace('#include <begin_vertex>', GROW.main)
      .replace('#include <project_vertex>', GROW.turn);
    shader.fragmentShader = `${VARYINGS}${BEHIND}${shader.fragmentShader}`
      .replace('#include <color_fragment>', PAINT)
      .replace('#include <lights_physical_pars_fragment>', THROUGH)
      .replace('#include <normal_fragment_begin>', LEAN)
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <opaque_fragment>', RIM);
  };

  override customProgramCacheKey(): string {
    return `kromie-${this.#fur.name}`;
  }
}
