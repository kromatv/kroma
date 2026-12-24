import { Color, DoubleSide, ShaderMaterial } from 'three';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { ONLY_LIGHT } from '#site/lib/scene/shaders';
import { acrossAt, type Shaft, widthAt } from '#site/lib/scene/shafts';
import { TIME } from '#site/lib/scene/time';

const ON_THE_GROUND = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const RIM = /* glsl */ `
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.18), 1.0);
  #include <colorspace_fragment>
}`;

const GLOW = /* glsl */ `
${AS_LIGHT_GLSL}
uniform vec3 uColor;
uniform float uRadius;
varying vec2 vAt;
void main() {
  float far = length(vAt);
  float away = abs(far - uRadius);
  float near = exp(-away * 46.0) * 0.26 + exp(-away * 10.0) * 0.045;
  float end = 1.0 - smoothstep(uRadius + 0.1, uRadius + 0.5, far);
  gl_FragColor = vec4(uColor * near * end, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

const CONE = /* glsl */ `
varying vec2 vAt;
varying float vWide;
void main() {
  vWide = mix(1.0, 0.012, uv.y);
  vAt = vec2((uv.x - 0.5) * vWide, uv.y);
  vec3 at = position;
  at.x *= vWide;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;

const SHAFT = /* glsl */ `
${AS_LIGHT_GLSL}
uniform vec3 uColor;
uniform float uTime;
uniform float uPhase;
varying vec2 vAt;
varying float vWide;
void main() {
  float core = pow(max(0.0, 1.0 - 2.0 * abs(vAt.x / vWide)), 2.6);
  float along = smoothstep(0.02, 0.45, vAt.y);
  float breath = 0.8 + 0.2 * sin(uTime * 0.7 + uPhase * 2.1);
  gl_FragColor = vec4(uColor * core * along * breath, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

const POOLS = /* glsl */ `
${AS_LIGHT_GLSL}
uniform vec3 uColors[6];
uniform float uAcross[6];
uniform float uWide;
uniform float uTime;
varying vec2 vAt;
void main() {
  vec3 light = vec3(0.0);
  for (int one = 0; one < 6; one++) {
    vec2 away = (vAt - vec2(uAcross[one], 0.0)) / vec2(uWide, 1.5 * uWide);
    float breath = 0.8 + 0.2 * sin(uTime * 0.7 + float(one) * 2.1);
    light += 0.34 * breath * exp(-1.6 * dot(away, away)) * uColors[one];
  }
  gl_FragColor = vec4(light, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** The thread of light at the foot of a step. */
export function rimMaterial(color: string): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: ON_THE_GROUND,
    fragmentShader: RIM,
    uniforms: { uColor: { value: new Color(color) } },
  });
}

/** What the thread of light throws on the ground around it, `radius` metres from the middle. */
export function glowMaterial(color: string, radius: number): ShaderMaterial {
  return new ShaderMaterial({
    ...ONLY_LIGHT,
    vertexShader: ON_THE_GROUND,
    fragmentShader: GLOW,
    uniforms: { uColor: { value: new Color(color) }, uRadius: { value: radius } },
  });
}

/** One lamp of a stage, seen from the side. Lamps with another `phase` breathe at another time. */
export function shaftMaterial(color: string, phase: number): ShaderMaterial {
  return new ShaderMaterial({
    ...ONLY_LIGHT,
    side: DoubleSide,
    vertexShader: CONE,
    fragmentShader: SHAFT,
    uniforms: {
      uColor: { value: new Color(color).multiplyScalar(0.3) },
      uTime: TIME,
      uPhase: { value: phase },
    },
  });
}

/** What six lamps of a stage leave on the ground, at this height. */
export function poolMaterial(shafts: readonly Shaft[], high: number): ShaderMaterial {
  return new ShaderMaterial({
    ...ONLY_LIGHT,
    vertexShader: ON_THE_GROUND,
    fragmentShader: POOLS,
    uniforms: {
      uColors: { value: shafts.map(({ color }) => new Color(color)) },
      uAcross: { value: shafts.map((shaft) => acrossAt(shaft, high)) },
      uWide: { value: widthAt(high) },
      uTime: TIME,
    },
  });
}
