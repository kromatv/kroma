import { ShaderMaterial, type Texture, type Vector2 } from 'three';
import { RIBS_GLSL, WALL, WALL_VERTEX } from '#site/lib/wall/ribs';

const FRAGMENT = /* glsl */ `
${RIBS_GLSL}
uniform sampler2D uFilm;
uniform vec2 uHalf;
varying vec2 vAt;

vec3 colorAt(vec2 edge) {
  vec2 at = 0.5 + 0.46 * edge / uHalf;
  vec3 color = vec3(0.0);
  for (int look = 0; look < 9; look++) {
    vec2 beside = vec2(mod(float(look), 3.0), floor(float(look) / 3.0)) - 1.0;
    color += texture2D(uFilm, at + 0.075 * beside).rgb;
  }
  return color / 9.0;
}

vec3 vivid(vec3 color) {
  float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
  return max(vec3(0.0), mix(vec3(grey), color, 1.5));
}

void main() {
  Rib rib = ribAt(vAt);
  vec2 edge = clamp(vAt, -uHalf, uHalf);
  vec2 away = vAt - edge;
  float far = length(away);
  vec3 color = vivid(colorAt(edge));
  float shine = shineOf(rib, normalize(vec3(-away, 0.12)));
  vec3 light = color * shine * 0.62 / (0.12 + far + 1.3 * far * far);
  float end = (1.0 - smoothstep(1.7, 3.1, abs(vAt.x))) * (1.0 - smoothstep(0.85, 1.75, abs(vAt.y)));
  gl_FragColor = onTheWall(rib, light, end);
  #include <colorspace_fragment>
  gl_FragColor.a = end;
}`;

/** The wall behind a television, lit from behind its edges in the colours of the film. `half` is
 *  half of what the television is wide and tall. */
export function filmWall(film: Texture, half: Vector2): ShaderMaterial {
  return new ShaderMaterial({
    ...WALL,
    vertexShader: WALL_VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uFilm: { value: film }, uHalf: { value: half } },
  });
}
