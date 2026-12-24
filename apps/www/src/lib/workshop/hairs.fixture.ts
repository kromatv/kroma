import { Camera, Group, InstancedBufferGeometry, Mesh, type Object3D, Scene } from 'three';
import { expect } from 'vitest';
import { rendererByHand } from '#site/lib/scene/renderer.fixture';

/** Draws so many hairs of a Kromie, each with so many corners. */
export function drawHairs(kromie: Object3D, count: number, corners: number): void {
  const hairs = kromie.getObjectByName('hairs');
  if (!(hairs instanceof Mesh && hairs.geometry instanceof InstancedBufferGeometry)) {
    return expect.unreachable('it has no hairs');
  }
  const { geometry, material } = hairs;
  geometry.setDrawRange(0, corners);
  geometry.instanceCount = count;
  const { asked } = rendererByHand({ wide: 1, tall: 1 });
  asked((gl) =>
    hairs.onAfterRender(gl, new Scene(), new Camera(), geometry, material, new Group()),
  );
}
