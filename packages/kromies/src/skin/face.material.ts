import { Color, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three';
import { KROMIES, type KromieName } from '../anatomy/who';
import type { Feeling } from '../feeling/feeling';
import { BEHIND, lampsBehind } from './behind';
import { CUSHION, FEATURES } from './face.glsl';

function uniformsFor(who: KromieName, lamps: number) {
  return {
    ...lampsBehind(who, lamps),
    uCream: { value: new Color(1, 0.87, 0.8) },
    uBlush: { value: new Color(1, 0.36, 0.34) },
    uIris: { value: new Color(KROMIES[who].iris) },
    uOpen: { value: new Vector2(1, 1) },
    uLid: { value: 0 },
    uSize: { value: 1 },
    uLook: { value: new Vector2() },
    uHeart: { value: 0 },
    uStar: { value: 0 },
    uBrow: { value: new Vector3() },
    uMouth: { value: new Vector4(0.02, 0.012, 0, 0) },
    uTongue: { value: 0 },
    uTear: { value: 0 },
  };
}

const VARYINGS =
  'varying vec2 vAt;\nvarying float vShade;\nvarying vec3 vRight;\nvarying vec3 vUp;\n';

const PLACE = /* glsl */ `
#include <begin_vertex>
vAt = position.xy - MIDDLE;
vShade = color.y;
vRight = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
vUp = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
`;

const PAINT = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb = features(cushion(vAt, vShade), vAt);
`;

const RELIEF = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + vRight * relief.x + vUp * relief.y);
`;

/** Only the eyes reflect the room. Cloth does not. */
const REFLECTED = /* glsl */ `
#include <lights_fragment_maps>
#ifdef USE_ENVMAP
  iblIrradiance *= 0.0;
  radiance *= gloss;
#endif
`;

const RIM = /* glsl */ `
outgoingLight += 0.5 * diffuseColor.rgb * behind(normal, normalize(vViewPosition)) * vShade * (1.0 - gloss);
#include <opaque_fragment>
`;

/** The face: a stuffed cushion, with the features of one feeling on it. */
export class FaceMaterial extends MeshStandardMaterial {
  readonly #uniforms: ReturnType<typeof uniformsFor>;

  constructor(who: KromieName, lamps: number) {
    super({ roughness: 0.78 });
    this.#uniforms = uniformsFor(who, lamps);
  }

  override onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    Object.assign(shader.uniforms, this.#uniforms);
    shader.vertexShader =
      `attribute vec4 color;\n${VARYINGS}${CUSHION}${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        PLACE,
      );
    shader.fragmentShader = `${VARYINGS}${BEHIND}${CUSHION}${FEATURES}${shader.fragmentShader}`
      .replace('#include <color_fragment>', PAINT)
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(roughness, 0.13, gloss);',
      )
      .replace('#include <normal_fragment_maps>', RELIEF)
      .replace('#include <lights_fragment_maps>', REFLECTED)
      .replace('#include <opaque_fragment>', RIM);
  };

  override customProgramCacheKey(): string {
    return 'kromie-face';
  }

  feel(feeling: Feeling): void {
    const to = this.#uniforms;
    to.uOpen.value.set(...feeling.open);
    to.uLook.value.set(...feeling.look);
    to.uBrow.value.set(feeling.brow, feeling.browLean, feeling.browLift);
    to.uMouth.value.set(feeling.mouthWidth, feeling.smile, feeling.gape, feeling.mouthLift);
    to.uLid.value = feeling.lid;
    to.uSize.value = feeling.size;
    to.uHeart.value = feeling.heart;
    to.uStar.value = feeling.star;
    to.uTongue.value = feeling.tongue;
    to.uTear.value = feeling.tear;
  }
}
