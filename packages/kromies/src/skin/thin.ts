import type { InstancedBufferGeometry, Mesh } from 'three';
import { type FurMaterial, HEIGHT } from './fur.material';
import { BENT, PLAIN } from './groom';
import { pixelAt, tallOf } from './pixel';

/** Pixels from the root of a hair to its end, under which nobody sees it bend. */
const SHORT = 7;

/** Pixels from the middle of a hair to its side, under which some hairs are left out. */
const NARROW = 0.5;

/** Draws as many hairs as there is room for on the screen, and plain ones where they are short. A
 *  Kromie far away, and one that is seen in the floor, needs a part of what it has up close. */
export function thin(hairs: Mesh<InstancedBufferGeometry, FurMaterial>): void {
  const { geometry, material } = hairs;
  const planted = geometry.getAttribute('root').count;
  hairs.onBeforeRender = (renderer, _, camera) => {
    HEIGHT.value = tallOf(renderer);
    const pixel = pixelAt(hairs, camera, HEIGHT.value);
    const long = (material.long * hairs.matrixWorld.getMaxScaleOnAxis()) / pixel;
    const { start, count } = long < SHORT ? PLAIN : BENT;
    geometry.setDrawRange(start, count);
    geometry.instanceCount = Math.ceil(planted * Math.min(1, material.wide / pixel / NARROW));
  };
}
