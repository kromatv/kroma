import { type Camera, type Object3D, Vector2, Vector3, type WebGLRenderer } from 'three';

const SIZE = new Vector2();
const PLACE = new Vector3();

/** Pixels from the top of what is drawn to its bottom: the canvas, or a picture for another one. */
export function tallOf(renderer: WebGLRenderer): number {
  return renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(SIZE).y;
}

/** Metres in a pixel, where this thing is, of a picture that is `tall` pixels high. */
export function pixelAt({ matrixWorld }: Object3D, camera: Camera, tall: number): number {
  const { z } = PLACE.setFromMatrixPosition(matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  return (-2 * z) / ((camera.projectionMatrix.elements[5] ?? 1) * tall);
}
