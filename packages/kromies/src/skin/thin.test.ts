import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  type Vector2,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import { HEIGHT } from './fur.material';
import { BENT, groomed, PLAIN } from './groom';
import { plushOf } from './plush';
import { thin } from './thin';

const PLANTED = 1000;

function rendererOf(tall: number, target: { height: number } | null = null) {
  return {
    getRenderTarget: () => target,
    getDrawingBufferSize: (size: Vector2) => size.set(2 * tall, tall),
  };
}

/** Draws a Kromie this many metres from the camera, and says what of its hairs was asked for. */
function drawn({ away, size = 1 }: { away: number; size?: number }, renderer = rendererOf(1000)) {
  const body = new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute([0, 1, 0, 1, 1, 0, 0, 2, 0], 3))
    .setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const hairs = new Mesh(groomed(body, PLANTED), plushOf('coco', 1).fur);
  hairs.position.z = -away;
  hairs.scale.setScalar(size);
  hairs.updateMatrixWorld(true);
  thin(hairs);
  const draw: (gl: WebGLRenderer) => void = (gl) =>
    hairs.onBeforeRender(
      gl,
      new Scene(),
      new PerspectiveCamera(30),
      hairs.geometry,
      hairs.material,
      new Group(),
    );
  Reflect.apply(draw, undefined, [renderer]);
  const { instanceCount, drawRange } = hairs.geometry;
  return { count: instanceCount, shape: drawRange };
}

describe('thin', () => {
  it('draws every hair, bent, on a Kromie seen up close', () => {
    expect(drawn({ away: 1 })).toEqual({ count: PLANTED, shape: BENT });
  });

  it('draws a part of them, and plain ones, on one far away', () => {
    const { count, shape } = drawn({ away: 8 });

    expect(count).toBeLessThan(PLANTED / 2);
    expect(count).toBeGreaterThan(PLANTED / 8);
    expect(shape).toEqual(PLAIN);
  });

  it('draws bent hairs again on a Kromie that is as much larger as it is far', () => {
    expect(drawn({ away: 8, size: 8 }).shape).toEqual(BENT);
  });

  it('draws fewer where it is seen in the floor, which is a smaller picture', () => {
    const { count } = drawn({ away: 2 }, rendererOf(1000, { height: 200 }));

    expect(count).toBeLessThan(drawn({ away: 2 }).count);
    expect(HEIGHT.value).toBe(1000);
  });
});
