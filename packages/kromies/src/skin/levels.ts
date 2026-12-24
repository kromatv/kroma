import type { BufferGeometry, Mesh } from 'three';
import { pixelAt, tallOf } from './pixel';

/** Some of the triangles of a mesh, which draw all of it. */
export interface Level {
  /** Its first corner, and how many it has. */
  start: number;
  count: number;
  /** How far it is from the real surface at most, in metres. */
  error: number;
}

/** Pixels that a surface can be off by without anybody seeing it. */
const UNSEEN = 0.5;

function levelsOf({ userData }: BufferGeometry): readonly Level[] {
  return userData.levels ?? [];
}

/** The triangles of a mesh for a Kromie seen up close. */
export function finest(mesh: BufferGeometry): Pick<Level, 'start' | 'count'> {
  const count = mesh.index?.count ?? mesh.attributes.position?.count ?? 0;
  return levelsOf(mesh)[0] ?? { start: 0, count };
}

/** Draws a mesh with as few triangles as its size on the screen allows. The model holds a few
 *  meshes of itself, from the finest to one for far away, made of the same corners. */
export function lighten(mesh: Mesh): void {
  const { geometry } = mesh;
  const lightestFirst = [...levelsOf(geometry)].reverse();
  const near = finest(geometry);
  geometry.setDrawRange(near.start, near.count);
  mesh.onBeforeRender = (renderer, _, camera) => {
    const pixel = pixelAt(mesh, camera, tallOf(renderer));
    const unseen = (UNSEEN * pixel) / mesh.matrixWorld.getMaxScaleOnAxis();
    const { start, count } = lightestFirst.find(({ error }) => error <= unseen) ?? near;
    geometry.setDrawRange(start, count);
  };
}
