import { Color, DoubleSide, ShaderMaterial } from 'three';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { TIME } from '#site/lib/scene/time';
import { WHEEL, WHEEL_GLSL } from '#site/lib/scene/wheel';

const ON_THE_GROUND = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const AROUND = /* glsl */ `
${WHEEL_GLSL}
uniform float uTime;
varying vec2 vAt;
vec3 around() {
  return wheel(atan(vAt.y, vAt.x) / 6.28318530718 + 0.03 * uTime);
}`;

const RIM = /* glsl */ `
${AROUND}
void main() {
  gl_FragColor = vec4(mix(around(), vec3(1.0), 0.22), 1.0);
  #include <colorspace_fragment>
}`;

const GLOW = /* glsl */ `
${AROUND}
${AS_LIGHT_GLSL}
uniform float uRadius;
void main() {
  float far = length(vAt);
  float away = abs(far - uRadius);
  float near = exp(-away * 26.0) * 0.55 + exp(-away * 6.0) * 0.32;
  float end = 1.0 - smoothstep(uRadius + 0.25, uRadius + 1.1, far);
  gl_FragColor = vec4(around() * near * end, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

const CONE = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  vec3 at = position;
  at.x *= mix(1.0, 0.012, uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;

const SHAFT = /* glsl */ `
${AS_LIGHT_GLSL}
uniform vec3 uColor;
uniform float uTime;
uniform float uPhase;
varying vec2 vAt;
void main() {
  float core = pow(max(0.0, 1.0 - 2.0 * abs(vAt.x - 0.5)), 2.6);
  float along = smoothstep(0.02, 0.45, vAt.y);
  float breath = 0.8 + 0.2 * sin(uTime * 0.7 + uPhase * 2.1);
  gl_FragColor = vec4(uColor * core * along * breath, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

const LIGHT = { transparent: true, premultipliedAlpha: true, depthWrite: false } as const;

/** The ring as a thread of light. It turns slowly. */
export function rimMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: ON_THE_GROUND,
    fragmentShader: RIM,
    uniforms: { uWheel: WHEEL, uTime: TIME },
  });
}

/** What the thread of light throws on the ground around it, `radius` metres from the middle. */
export function glowMaterial(radius: number): ShaderMaterial {
  return new ShaderMaterial({
    ...LIGHT,
    vertexShader: ON_THE_GROUND,
    fragmentShader: GLOW,
    uniforms: { uWheel: WHEEL, uTime: TIME, uRadius: { value: radius } },
  });
}

/** One lamp of a stage, seen from the side. Lamps with another `phase` breathe at another time. */
export function shaftMaterial(color: string, phase: number): ShaderMaterial {
  return new ShaderMaterial({
    ...LIGHT,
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
