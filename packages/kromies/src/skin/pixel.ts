import { type Camera, type Object3D, Vector2, Vector3, type WebGLRenderer } from 'three';
import { numberAt } from './numbers';

const SIZE = new Vector2();
const PLACE = new Vector3();

/** Pixels from the top of what is drawn to its bottom, for the shaders. */
export const HEIGHT = { value: 1000 };

/** Metres in a pixel, where this thing is, on the canvas or in a picture for another one. */
export function pixelAt(
  { matrixWorld }: Object3D,
  camera: Camera,
  renderer: WebGLRenderer,
): number {
  HEIGHT.value = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(SIZE).y;
  const { z } = PLACE.setFromMatrixPosition(matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  return (-2 * z) / (numberAt(camera.projectionMatrix.elements, 5) * HEIGHT.value);
}
