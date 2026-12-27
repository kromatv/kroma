import { ShaderMaterial, Uniform } from 'three';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { SPACING } from '#site/lib/house/flow';
import type { Stream } from '#site/lib/house/stream';

const VERTEX = /* glsl */ `
centroid varying float vAlong;
centroid varying vec3 vNormal;
void main() {
  vAlong = uv.x;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PULSE = /* glsl */ `
uniform vec3 uColor;
uniform float uLong;
uniform float uTravelled;
uniform float uStart;
centroid varying float vAlong;
centroid varying vec3 vNormal;

float pulse(float along) {
  float behind = mod(uTravelled - along, ${SPACING.toFixed(2)});
  float head = smoothstep(${SPACING.toFixed(2)} - 0.05, ${SPACING.toFixed(2)}, behind);
  return max(exp(-4.0 * behind), head);
}`;

const CABLE = /* glsl */ `
${PULSE}
void main() {
  float along = uStart + vAlong * uLong;
  float light = pulse(along);
  float round = 0.55 + 0.45 * normalize(vNormal).z;
  vec3 seen = uColor * (0.3 + 1.9 * light) * round + vec3(1.0) * pow(light, 4.0);
  gl_FragColor = vec4(seen, 1.0);
  #include <colorspace_fragment>
}`;

const AIR = /* glsl */ `
${PULSE}
${AS_LIGHT_GLSL}
uniform float uSoft;
void main() {
  float light = pulse(uStart + vAlong * uLong);
  float facing = max(0.0, normalize(vNormal).z);
  float core = smoothstep(0.0, 0.6, facing);
  float glow = 0.34 * pow(facing, 3.5);
  vec3 seen = mix(uColor * (0.72 + 0.9 * light) + vec3(0.75 * pow(light, 4.0)), uColor * (0.55 + 0.9 * light) * glow, uSoft);
  gl_FragColor = vec4(seen * mix(core, smoothstep(0.0, 0.05, vAlong), uSoft) * smoothstep(1.0, 0.98, vAlong), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** One stretch of the way of a stream, that starts so many metres from the server. */
export interface Stretch {
  start: number;
  long: number;
  /** A cable on a wall, a thread of light where there is none, or the glow around that thread. */
  as: 'cable' | 'thread' | 'glow';
}

/** What a stretch is made of, with light that runs through it. */
export function cableMaterial(stream: Stream, { start, long, as }: Stretch) {
  const isLight = as !== 'cable';
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: isLight ? AIR : CABLE,
    transparent: isLight,
    premultipliedAlpha: true,
    depthWrite: !isLight,
    uniforms: {
      uColor: new Uniform(stream.color),
      uLong: new Uniform(long),
      uStart: new Uniform(start),
      uTravelled: stream.travelled,
      uSoft: new Uniform(as === 'glow' ? 1 : 0),
    },
  });
}
