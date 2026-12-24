import { ShaderMaterial, type Texture, Vector3 } from 'three';
import where from '#site/assets/plane/cabin.json';
import { TABLET_GLSL, TABLET_LIGHT } from '#site/lib/offline/tablet';

/** Where the cabin was drawn from: the light on it is right for a reader who is there. */
export const READER = new Vector3(0, 2.34, 6.6);

const LOOKED_AT = new Vector3(0, 0.1, 0);
const FIELD_OF_VIEW = 36;

const DRAWN = [0.448, 0.368] as const;

/** What was drawn on its own, so that nothing is missing behind something else. */
export const LAYERS = ['wall', 'far', 'second', 'first', 'tray', 'wing'] as const;

type Layer = (typeof LAYERS)[number];

const VERTEX = /* glsl */ `
uniform vec3 uReader;
varying vec3 vFrom;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vFrom = place.xyz - uReader;
  gl_Position = projectionMatrix * viewMatrix * place;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uPicture;
uniform vec3 uReader;
uniform vec3 uAhead;
uniform vec3 uUp;
uniform vec4 uWhere;
uniform vec2 uDrawn;
varying vec3 vFrom;
${TABLET_GLSL}
void main() {
  vec2 at = vec2(vFrom.x, dot(vFrom, uUp)) / dot(vFrom, uAhead);
  at = clamp(at, -uDrawn, uDrawn);
  vec3 seen = texture2D(uPicture, uWhere.xy + uWhere.zw * (0.5 + at)).rgb;
  seen += (0.25 + seen) * tabletOn(vFrom + uReader);
  gl_FragColor = vec4(seen, 1.0);
  #include <colorspace_fragment>
}`;

/** A layer of the cabin, with the light that was drawn for it laid on its shape. */
export function cabinMaterial(picture: Texture, layer: Layer): ShaderMaterial {
  const ahead = LOOKED_AT.clone().sub(READER).normalize();
  const across = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  const { offset, scale } = where[layer];
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uPicture: { value: picture },
      uReader: { value: READER },
      uAhead: { value: ahead.clone().multiplyScalar(across) },
      uUp: { value: new Vector3(1, 0, 0).cross(ahead) },
      uWhere: { value: [...offset, ...scale] },
      uDrawn: { value: DRAWN },
      ...TABLET_LIGHT,
    },
  });
}
