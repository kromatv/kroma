import { ShaderMaterial, type Texture } from 'three';
import { TIME } from '#site/lib/scene/time';
import { WHEEL, WHEEL_GLSL } from '#site/lib/scene/wheel';
import { RIBS_GLSL, WALL, WALL_VERTEX } from '#site/lib/wall/ribs';

const FRAGMENT = /* glsl */ `
${WHEEL_GLSL}
${RIBS_GLSL}
#define LAMPS 12
uniform float uTime;
uniform sampler2D uGlow;
varying vec2 vAt;

const vec2 GLOWS = vec2(7.2, 2.7);

float hash(float at) {
  return fract(sin(at * 127.1) * 43758.5453);
}

vec3 fromTheRing(Rib rib, float turned) {
  vec3 light = vec3(0.0);
  for (int lamp = 0; lamp < LAMPS; lamp++) {
    float turn = (float(lamp) + 0.5) / float(LAMPS);
    float angle = 6.2831853 * turn;
    vec3 way = vec3(0.44 * sin(angle), 0.44 * cos(angle), 0.13) - rib.at;
    float far = dot(way, way);
    float near = 1.0 / (0.06 + far + 0.35 * far * far);
    light += wheel(turn - 0.0833 + turned) * shineOf(rib, way / sqrt(far)) * near;
  }
  return 0.2 * light;
}

vec3 fromTheLetters(Rib rib, vec3 color) {
  vec2 glow = max(texture2D(uGlow, vAt / GLOWS + 0.5).rg - 0.012, vec2(0.0));
  vec3 warm = mix(color, vec3(1.0, 0.96, 0.9), 0.35);
  return warm * dot(glow, vec2(0.55, 0.3)) * (0.35 + 0.65 * rib.normal.z);
}

vec3 alongTheRib(Rib rib, vec3 color) {
  float side = hash(rib.number) > 0.5 ? 1.0 : -1.0;
  float pace = mix(0.05, 0.11, hash(rib.number + 4.0));
  float head = mix(0.4, 6.0, fract(hash(rib.number + 9.0) + uTime * pace));
  float behind = head - side * vAt.y;
  float beam = step(0.0, behind) * exp(-2.4 * behind - 0.55 * head - 0.35 * abs(vAt.x));
  float lit = step(0.52, hash(rib.number + 2.0)) * exp(-22.0 * rib.across * rib.across);
  return 1.3 * lit * beam * mix(color, vec3(1.0), 0.25);
}

void main() {
  Rib rib = ribAt(vAt);
  float turned = 0.019 * uTime;
  vec3 color = wheel(atan(vAt.x, vAt.y) / 6.2831853 + turned);
  vec3 light = fromTheRing(rib, turned) + fromTheLetters(rib, color) + alongTheRib(rib, color);
  float end = (1.0 - smoothstep(2.6, 5.4, abs(vAt.x))) * (1.0 - smoothstep(1.4, 4.6, abs(vAt.y)));
  gl_FragColor = onTheWall(rib, light, end);
  #include <colorspace_fragment>
  gl_FragColor.a = end;
}`;

/** The wall behind the name of KROMA, lit by the lamps in its ring and by what shines out from
 *  behind its letters. */
export function signWall(glow: Texture): ShaderMaterial {
  return new ShaderMaterial({
    ...WALL,
    vertexShader: WALL_VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime: TIME, uWheel: WHEEL, uGlow: { value: glow } },
  });
}
