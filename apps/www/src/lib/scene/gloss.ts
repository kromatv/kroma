import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';

const VERTEX = /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vMirrored;
varying vec2 vAt;
void main() {
  vMirrored = textureMatrix * vec4(position, 1.0);
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
uniform vec3 color;
uniform sampler2D tDiffuse;
varying vec4 vMirrored;
varying vec2 vAt;
void main() {
  vec2 at = vMirrored.xy / vMirrored.w;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float blur = mix(0.002, 0.02, smoothstep(0.0, 1.6, -vAt.y));
  vec4 seen = vec4(0.0);
  for (int ring = 0; ring < 12; ring++) {
    float step = float(ring);
    float angle = turn + step * 2.39996;
    seen += texture2D(tDiffuse, at + blur * sqrt((step + 0.5) / 12.0) * vec2(cos(angle), sin(angle)));
  }
  seen /= 12.0;
  float end = 1.0 - smoothstep(0.55, 1.0, length(vAt / vec2(4.3, 2.2)));
  gl_FragColor = vec4(seen.rgb * color * end, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** A black floor so polished that it shows what stands on it. */
export const GLOSS = {
  name: 'Gloss',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: VERTEX,
  fragmentShader: FRAGMENT,
};
