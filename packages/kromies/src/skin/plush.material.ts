import { WHEEL_COLORS } from '@kromatv/ui/tokens/colors';
import { Color, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three';
import { KROMIES, type KromieName } from '../anatomy/who';
import type { Feeling } from '../feeling/feeling';
import { BODY } from './body.glsl';
import { FEATURES } from './face.glsl';
import { FIBRES, GROW } from './plush.glsl';

const FUR = 0.018;
const DENSITY = 210;

/** The ring's colours are for a flat mark. Cloth in a soft light needs them stronger. */
function dyed(color: string): Color {
  return new Color(color).offsetHSL(0, 0.12, -0.02);
}

function soleOf(segment: number): number {
  return [1, 0, 3, 4, 3, 0][segment] ?? segment;
}

function uniformsFor(who: KromieName) {
  const { segment, iris } = KROMIES[who];
  const ring = WHEEL_COLORS.map(dyed);
  return {
    uRing: { value: ring },
    uLimb: { value: ring[segment] },
    uSole: { value: ring[soleOf(segment)] },
    uCream: { value: new Color(0.95, 0.8, 0.68) },
    uBlush: { value: new Color(0.95, 0.3, 0.3) },
    uIris: { value: new Color(iris) },
    uFur: { value: FUR },
    uDensity: { value: DENSITY },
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

const VARYINGS = 'varying vec3 vRest;\nvarying vec3 vOut;\nvarying float vLayer;\n';

const PAINT = /* glsl */ `
float bare = onFace(vRest);
if (vLayer > 0.0) {
  diffuseColor.a = fibre(vRest, normalize(vOut), vLayer) * (1.0 - bare);
  if (diffuseColor.a < 0.04) discard;
}
diffuseColor.rgb = bodyColor(vRest) * mix(0.62, 1.3, vLayer);
if (bare > 0.0) {
  diffuseColor.rgb = mix(diffuseColor.rgb, features(faceColor(vRest), vRest.xy - MIDDLE.xy), bare);
}
`;

const RIM = /* glsl */ `
float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
outgoingLight += diffuseColor.rgb * edge * 0.55 * (1.0 - bare);
#include <opaque_fragment>
`;

/** The plush of a Kromie: its colours, its fibres and its face, on one body. */
export class PlushMaterial extends MeshStandardMaterial {
  readonly uniforms: ReturnType<typeof uniformsFor>;

  constructor(who: KromieName) {
    super({ roughness: 0.82, alphaToCoverage: true });
    this.uniforms = uniformsFor(who);
  }

  override onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    Object.assign(shader.uniforms, this.uniforms);
    shader.vertexShader = `attribute float layer;\nuniform float uFur;\n${VARYINGS}${BODY}${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n${GROW}`,
    );
    shader.fragmentShader = `${VARYINGS}${BODY}${FIBRES}${FEATURES}${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`)
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(roughness, 0.16, gloss * bare);',
      )
      .replace('#include <opaque_fragment>', RIM);
  };

  override customProgramCacheKey(): string {
    return 'kromie-plush';
  }

  feel(feeling: Feeling): void {
    const to = this.uniforms;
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
