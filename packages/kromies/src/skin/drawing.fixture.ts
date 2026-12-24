import {
  type BufferGeometry,
  Group,
  type Material,
  type Mesh,
  PerspectiveCamera,
  Scene,
  type Vector2,
  type WebGLRenderer,
} from 'three';

/** Draws on a canvas that is `tall` pixels high, or on a picture for another one. */
export function rendererOf(tall: number, target: { height: number } | null = null) {
  return {
    getRenderTarget: () => target,
    getDrawingBufferSize: (size: Vector2) => size.set(2 * tall, tall),
  };
}

export interface Seen {
  /** Metres from the camera. */
  away: number;
  size?: number;
}

/** Puts a mesh before the camera and tells it that it is about to be drawn. */
export function aboutToDraw(
  mesh: Mesh<BufferGeometry, Material>,
  { away, size = 1 }: Seen,
  renderer = rendererOf(1000),
): void {
  mesh.position.z = -away;
  mesh.scale.setScalar(size);
  mesh.updateMatrixWorld(true);
  const draw: (gl: WebGLRenderer) => void = (gl) =>
    mesh.onBeforeRender(
      gl,
      new Scene(),
      new PerspectiveCamera(30),
      mesh.geometry,
      mesh.material,
      new Group(),
    );
  Reflect.apply(draw, undefined, [renderer]);
}
