import { Color, MeshStandardMaterial } from 'three';

const PLACE = /* glsl */ `
#include <begin_vertex>
vPlace = position;
vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
`;

/** What stands on it, as the round things it is made of. Further from it, they are softer in it. */
const SEEN = /* glsl */ `
uniform vec3 uOwn;
varying vec3 vPlace;
varying vec3 vEye;

float seenIn(vec3 middle, vec3 size, vec3 ray) {
  vec3 from = (vPlace - middle) / size;
  vec3 way = normalize(ray / size);
  float along = -dot(from, way);
  float soft = 0.12 + 1.1 * max(along, 0.0) * size.y;
  return (1.0 - smoothstep(1.0 - soft, 1.0 + soft, length(from + way * along))) * step(0.0, along);
}

vec3 mirrored() {
  vec3 ray = normalize(vPlace - vEye);
  float shine = 0.10 + 0.90 * pow(1.0 - abs(ray.y), 3.0);
  ray.y = abs(ray.y);
  float foot = max(seenIn(vec3(-0.099, 0.045, 0.035), vec3(0.074, 0.052, 0.100), ray),
                   seenIn(vec3(0.099, 0.045, 0.035), vec3(0.074, 0.052, 0.100), ray));
  float ring = seenIn(vec3(0.0, 0.34, -0.01), vec3(0.27, 0.29, 0.10), ray);
  vec3 low = mix(vec3(0.05, 0.22, 0.45), vec3(0.05, 0.30, 0.15), smoothstep(-0.1, 0.1, vPlace.x));
  return (mix(0.45 * low * ring, uOwn * 0.75, foot)) * shine * step(-0.004, vPlace.y);
}
`;

const SHONE = /* glsl */ `
outgoingLight += mirrored();
#include <opaque_fragment>
`;

/** Black and polished, for a step that a Kromie of this colour stands on. */
export class PolishedMaterial extends MeshStandardMaterial {
  readonly #own: Color;

  constructor(color: string) {
    super({ color: '#030305', roughness: 0.22, metalness: 0.2, envMapIntensity: 0.15 });
    this.#own = new Color(color);
  }

  override onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    shader.uniforms.uOwn = { value: this.#own };
    shader.vertexShader =
      `varying vec3 vPlace;\nvarying vec3 vEye;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        PLACE,
      );
    shader.fragmentShader = `${SEEN}${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      SHONE,
    );
  };

  override customProgramCacheKey(): string {
    return 'polished';
  }
}
