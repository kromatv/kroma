import { type IUniform, MeshStandardMaterial } from 'three';
import { SHADED } from './hair.glsl';

const PLACE = /* glsl */ `
#include <begin_vertex>
float pad = 1.0 - smoothstep(0.003, 0.014, position.y);
vDye = 1.02 * shaded(dye(position, color.x), mix(color.y, 0.96, pad));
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
      `attribute vec4 color;\nvarying vec3 vDye;\n${SHADED}${this.#dye}${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        PLACE,
      );
    shader.fragmentShader = `varying vec3 vDye;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vDye;')
      .replace('#include <lights_fragment_maps>', '');
  };

  override customProgramCacheKey(): string {
    return 'kromie-skin';
  }
}
