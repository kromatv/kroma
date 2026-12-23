import { ShaderMaterial } from 'three';
import { FAR_AWAY_GLSL, HEAVEN_GLSL } from '#site/lib/offline/outside';
import { TIME } from '#site/lib/scene/time';

const VERTEX = /* glsl */ `
${FAR_AWAY_GLSL}
varying vec2 vTo;
void main() {
  vTo = position.xy;
  gl_Position = farAway(vTo);
}`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vTo;
${HEAVEN_GLSL}

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453);
}

float smoothGrain(vec2 at) {
  vec2 cell = floor(at);
  vec2 way = fract(at);
  way = way * way * (3.0 - 2.0 * way);
  return mix(mix(grain(cell), grain(cell + vec2(1.0, 0.0)), way.x),
             mix(grain(cell + vec2(0.0, 1.0)), grain(cell + vec2(1.0, 1.0)), way.x), way.y);
}

float veil(vec2 at) {
  float all = 0.0;
  float size = 0.5;
  for (int one = 0; one < 5; one++) {
    all += size * smoothGrain(at);
    at = 2.03 * at + vec2(7.3, 1.9);
    size *= 0.5;
  }
  return all;
}

void main() {
  vec3 color = heaven(vTo);
  float high = veil(vec2(16.0 * vTo.x + 0.012 * uTime, 90.0 * vTo.y));
  float where = smoothstep(0.008, 0.03, vTo.y) * smoothstep(0.13, 0.05, vTo.y);
  float near = exp(-11.0 * toTheSun(vTo));
  color += mix(vec3(0.34, 0.1, 0.16), vec3(1.0, 0.42, 0.16), near) * 0.7 * where * smoothstep(0.46, 0.82, high);
  float sun = toTheSun(vTo);
  color += vec3(1.0, 0.62, 0.26) * 0.8 * exp(-90.0 * sun);
  color = mix(color, vec3(1.0, 0.93, 0.74), smoothstep(0.009, 0.0079, length(vTo - SUN)));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

/** A sunset, with thin clouds high above the plane. What it is drawn on is in slopes. */
export function skyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime: TIME },
    depthWrite: false,
  });
}
