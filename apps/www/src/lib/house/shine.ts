import { MeshBasicMaterial, ShaderMaterial, type Texture } from 'three';

const VERTEX = /* glsl */ `
attribute vec4 color;
varying vec3 vShine;
void main() {
  vShine = color.rgb * color.rgb * vec3(0.34, 0.25, 0.16);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vShine;
void main() {
  gl_FragColor = vec4(1.0 - exp(-1.4 * vShine), 1.0);
  #include <colorspace_fragment>
}`;

/** What gives light: bulbs, and the windows of lamps. */
export function lampMaterial(): ShaderMaterial {
  return new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT });
}

/** The posters on the walls, in the light of the room. */
export function posterMaterial(posters: Texture): MeshBasicMaterial {
  return new MeshBasicMaterial({ map: posters, color: '#6d6d74', toneMapped: false });
}

/** The sky behind a window at night. */
export function nightMaterial(): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: '#0a1124', toneMapped: false });
}
