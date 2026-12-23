import { type Camera, PerspectiveCamera, Vector3 } from 'three';
import { type HouseName, NAMES } from '#site/lib/house/plan';
import type { Place } from '#site/lib/house/at-rest';
import { byTheBench } from '#site/lib/house/bench';
import { aspectOf, FIELD_OF_VIEW, type Shape, viewOf } from '#site/lib/house/view';

const SPOT = new Vector3();

/** Where a name goes in the picture that this camera takes. */
export function placeOf(name: HouseName, shape: Shape, camera: Camera): Place {
  const spot = name === 'phone' ? byTheBench(NAMES.phone, shape) : NAMES[name];
  const { x, y } = SPOT.fromArray(spot).project(camera);
  return { x: (1 + x) / 2, y: (1 - y) / 2 };
}

/** The camera of a house that nobody has turned. */
export function cameraOf(shape: Shape): Camera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, aspectOf(shape), 0.1, 100);
  const { from, at } = viewOf(aspectOf(shape), { yaw: 0, pitch: 0 });
  camera.position.copy(from);
  camera.lookAt(at);
  camera.updateMatrixWorld();
  return camera;
}
