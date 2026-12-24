import { BufferGeometry, Group, InstancedBufferGeometry, Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { watchHairs } from './drawn';
import { drawHairs } from './hairs.fixture';

function kromie(geometry: BufferGeometry = new InstancedBufferGeometry()): Group {
  const hairs = new Mesh(geometry);
  hairs.name = 'hairs';
  return new Group().add(hairs);
}

/** Some of the plush under the hairs, with so many of its corners drawn. */
function plush(name: string, corners: number): Mesh {
  const part = new Mesh(new BufferGeometry());
  part.geometry.setDrawRange(0, corners);
  part.name = name;
  return part;
}

describe('watchHairs', () => {
  it('counts the triangles of the body and those of the hairs that are drawn', () => {
    const body = kromie().add(plush('fur', 3000), plush('face', 600));
    const onDrawn = vi.fn();
    watchHairs(body, onDrawn);

    drawHairs(body, 90_000, 6);
    drawHairs(body, 30_000, 3);

    expect(onDrawn.mock.calls).toEqual([
      [{ hairs: 90_000, triangles: 181_200 }],
      [{ hairs: 30_000, triangles: 31_200 }],
    ]);
  });

  it('says nothing while the count stays the same', () => {
    const body = kromie();
    const onDrawn = vi.fn();
    watchHairs(body, onDrawn);

    drawHairs(body, 100, 3);
    drawHairs(body, 100, 3);

    expect(onDrawn).toHaveBeenCalledTimes(1);
  });

  it('counts no more once it is stopped', () => {
    const body = kromie();
    const onDrawn = vi.fn();
    const stop = watchHairs(body, onDrawn);

    stop();
    drawHairs(body, 100, 3);

    expect(onDrawn).not.toHaveBeenCalled();
  });

  it.each([
    ['no hairs', new Group()],
    ['hairs that are not drawn in one call', kromie(new BufferGeometry())],
  ])('has nothing to count on something with %s', (_, body) => {
    const onDrawn = vi.fn();

    const stop = watchHairs(body, onDrawn);

    expect(stop).not.toThrow();
    expect(onDrawn).not.toHaveBeenCalled();
  });
});
