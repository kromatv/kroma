import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';

export const FLOOR_VERTEX = /* glsl */ `
uniform mat4 uThrough;
varying vec3 vPlace;
varying vec4 vThrough;
varying vec2 vAcross;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz;
  vThrough = uThrough * place;
  vAcross = 2.0 * uv - 1.0;
  gl_Position = projectionMatrix * viewMatrix * place;
}`;

/** `uLens` is where the lens begins and ends to see, and how far it draws near. */
export const FLOOR_FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
#define LOOKS 14
#define GROPES 8
uniform sampler2D uSeen;
uniform highp sampler2D uDeep;
uniform vec3 uLens;
uniform vec2 uSize;
varying vec3 vPlace;
varying vec4 vThrough;
varying vec2 vAcross;

float grainAt(vec2 at) {
  return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))));
}

vec2 beside(int look, int looks, float turn) {
  float angle = turn + 2.3999632 * float(look);
  return sqrt((float(look) + 0.5) / float(looks)) * vec2(cos(angle) * uSize.y / uSize.x, sin(angle));
}

float beyond(vec2 at, float turn) {
  float all = 0.0;
  float found = 0.0;
  for (int look = 0; look < GROPES; look++) {
    float deep = textureLod(uDeep, at + 0.03 * beside(look, GROPES, turn), 0.0).r;
    float away = uLens.x * uLens.y / (uLens.y - deep * (uLens.y - uLens.x));
    float there = step(deep, 0.9999);
    all += there * max(0.0, away - vThrough.w);
    found += there;
  }
  return found > 0.0 ? all / found : 0.6;
}

void main() {
  float grain = grainAt(gl_FragCoord.xy);
  float turn = 6.2831853 * grain;
  vec2 at = 0.5 + 0.5 * vThrough.xy / vThrough.w;
  float gap = beyond(at, turn);
  float soft = min(0.1, 0.0012 + 0.5 * uLens.z * 0.085 * gap / (vThrough.w + gap));
  vec3 seen = vec3(0.0);
  for (int look = 0; look < LOOKS; look++) {
    vec2 place = at + soft * beside(look, LOOKS, turn);
    seen += textureLod(uSeen, place, log2(1.0 + 0.55 * soft * uSize.y)).rgb / float(LOOKS);
  }
  float steep = normalize(cameraPosition - vPlace).y;
  float shine = 0.08 + 0.92 * pow(1.0 - steep, 4.0);
  float end = 1.0 - smoothstep(0.45, 1.0, length(vAcross));
  gl_FragColor = vec4(min(seen, vec3(2.0)) * shine, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb * end);
}`;
