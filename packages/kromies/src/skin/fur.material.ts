import {
  CustomBlending,
  type IUniform,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ZeroFactor,
} from 'three';
import { FIBRES, GROW, SHADED } from './plush.glsl';
import { strands } from './strands';

/** What tells one fur from another. */
interface Fur {
  name: string;
  /** Metres. */
  length: number;
  uniforms: Record<string, IUniform>;
  /** GLSL that declares `vec3 dye(vec3 rest, float onRing)`. */
  dye: string;
}

const VARYINGS =
  'varying vec3 vRest;\nvarying vec3 vZone;\nvarying vec2 vStrand;\nvarying float vLayer;\n';

const PAINT = /* glsl */ `
#include <color_fragment>
vec4 strand = texture2D(uStrands, vStrand);
if (vLayer > 0.0) {
  diffuseColor.a = fibre(strand, vLayer);
  if (diffuseColor.a < 0.04) discard;
}
diffuseColor.rgb = shaded(dye(vRest, vZone.x), vZone.y);
diffuseColor.rgb *= mix(0.6, 1.22, vLayer) * (0.92 + 0.16 * strand.b);
`;

const RIM = /* glsl */ `
float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
outgoingLight += diffuseColor.rgb * edge * 0.55 * vZone.y;
#include <opaque_fragment>
`;

/** A thin fibre covers part of a pixel. What it covers must not let the page through. */
const OPAQUE_ON_THE_PAGE = {
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: ZeroFactor,
  blendSrcAlpha: OneFactor,
  blendDstAlpha: OneMinusSrcAlphaFactor,
} as const;

/** Fur on a body that is drawn as many times as it has layers. */
export class FurMaterial extends MeshStandardMaterial {
  readonly #fur: Fur;

  constructor(fur: Fur) {
    super({ roughness: 0.82, alphaToCoverage: true, ...OPAQUE_ON_THE_PAGE });
    this.#fur = fur;
  }

  override onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    const { uniforms, length, dye } = this.#fur;
    Object.assign(shader.uniforms, uniforms, {
      uFur: { value: length },
      uStrands: { value: strands() },
    });
    shader.vertexShader = `${VARYINGS}${GROW.declare}${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      GROW.main,
    );
    shader.fragmentShader = `${VARYINGS}${SHADED}${dye}${FIBRES}${shader.fragmentShader}`
      .replace('#include <color_fragment>', PAINT)
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <opaque_fragment>', RIM);
  };

  override customProgramCacheKey(): string {
    return `kromie-${this.#fur.name}`;
  }
}
