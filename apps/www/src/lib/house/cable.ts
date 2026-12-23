import { ShaderMaterial, Uniform } from 'three';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { SPACING } from '#site/lib/house/flow';
import type { Stream } from '#site/lib/house/stream';

const VERTEX = /* glsl */ `
varying float vAlong;
varying vec3 vNormal;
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
varying float vAlong;
varying vec3 vNormal;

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
  float round = 0.55 + 0.45 * vNormal.z;
  vec3 seen = uColor * (0.3 + 1.9 * light) * round + vec3(1.0) * pow(light, 4.0);
  gl_FragColor = vec4(seen, 1.0);
  #include <colorspace_fragment>
}`;

const AIR = /* glsl */ `
${PULSE}
${AS_LIGHT_GLSL}
void main() {
  float along = uStart + vAlong * uLong;
  float light = pulse(along);
  float ends = smoothstep(0.0, 0.05, vAlong) * smoothstep(1.0, 0.97, vAlong);
  gl_FragColor = vec4((uColor * (0.22 + 1.2 * light) + vec3(pow(light, 5.0))) * ends, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** One stretch of the way of a stream, that starts so many metres from the server. */
export interface Stretch {
  start: number;
  long: number;
  isInTheAir: boolean;
}

/** A cable, or a thread of light where there is none, with light that runs through it. */
export function cableMaterial(stream: Stream, { start, long, isInTheAir }: Stretch) {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: isInTheAir ? AIR : CABLE,
    transparent: isInTheAir,
    premultipliedAlpha: true,
    depthWrite: !isInTheAir,
    uniforms: {
      uColor: new Uniform(stream.color),
      uLong: new Uniform(long),
      uStart: new Uniform(start),
      uTravelled: new Uniform(0),
    },
  });
}
