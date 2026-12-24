import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';

/** A plane that knows where it is on itself: `vAt` goes from 0 to 1. */
export const FLAT_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** A shape that knows where each of its points is, before it is put in its place: `vPlace`. */
export const PLACED_VERTEX = /* glsl */ `
varying vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** For what only adds light to what is behind it. `asLight` gives its colour. */
export const ONLY_LIGHT = {
  transparent: true,
  premultipliedAlpha: true,
  depthWrite: false,
} as const;

export interface AirSource {
  /** GLSL that says where a vertex is on the air, for `vAt`. */
  at: string;
  /** The names that `light` needs. */
  names: string;
  /** GLSL that says which `vec3` of `light` there is at `vAt`. */
  light: string;
}

/** Air over the page, that only adds light to what is behind it. There is none under the floor. */
export function airOf({ at, names, light }: AirSource) {
  const shared = 'varying vec2 vAt;\nvarying float vHigh;';
  return {
    ...ONLY_LIGHT,
    vertexShader: /* glsl */ `
${shared}
void main() {
  vAt = ${at};
  vec4 place = modelMatrix * vec4(position, 1.0);
  vHigh = place.y;
  gl_Position = projectionMatrix * viewMatrix * place;
}`,
    fragmentShader: /* glsl */ `
${AS_LIGHT_GLSL}
${shared}
${names}
void main() {
  ${light}
  gl_FragColor = vec4(light * step(-0.001, vHigh), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`,
  };
}
