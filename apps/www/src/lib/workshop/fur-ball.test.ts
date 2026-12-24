import {
  type BufferAttribute,
  type InstancedBufferGeometry,
  type InterleavedBufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FurBall, planted } from './fur-ball';

const MANY = 600;

function rows(of: BufferAttribute | InterleavedBufferAttribute, count = of.count): Vector3[] {
  return Array.from({ length: count }, (_, at) => new Vector3().fromBufferAttribute(of, at));
}

function middleOf(points: readonly Vector3[]): number {
  const sum = points.reduce((all, point) => all.add(point), new Vector3());
  return sum.divideScalar(points.length).length();
}

function partsOf(ball: FurBall) {
  return ball.children.map((part) =>
    part instanceof Mesh && part.material instanceof ShaderMaterial
      ? { geometry: part.geometry, material: part.material }
      : expect.unreachable('a part has no shader'),
  );
}

function rootsOf(hairs: InstancedBufferGeometry, count?: number): Vector3[] {
  return rows(hairs.getAttribute('root'), count);
}

describe('planted', () => {
  it('plants every hair on the ball', () => {
    const lengths = rootsOf(planted(MANY)).map((root) => root.length());

    expect(lengths).toHaveLength(MANY);
    expect(Math.min(...lengths)).toBeCloseTo(1, 5);
    expect(Math.max(...lengths)).toBeCloseTo(1, 5);
  });

  it('spreads the first of them as evenly as all of them', () => {
    const hairs = planted(MANY);

    expect(middleOf(rootsOf(hairs))).toBeLessThan(0.02);
    expect(middleOf(rootsOf(hairs, MANY / 6))).toBeLessThan(0.06);
  });

  it('leads each hair to the middle of its tuft, and says how near it is', () => {
    const tufts = planted(MANY).getAttribute('tuft');
    const ways = rows(tufts).map((way) => way.length());
    const nears = ways.map((_, at) => tufts.getW(at));

    for (const [at, way] of ways.entries()) {
      expect(nears[at]).toBeCloseTo(Math.max(0, 1 - way), 5);
    }
    expect(Math.max(...nears)).toBeGreaterThan(0.9);
    expect(Math.min(...nears)).toBeLessThan(0.3);
  });

  it('draws a hair as a ribbon that starts and ends in a point', () => {
    const { index, attributes } = planted(1);

    expect(rows(attributes.position ?? expect.unreachable('it has no shape'))).toEqual(
      [
        [0, 0],
        [-1, Math.fround(0.4)],
        [1, Math.fround(0.4)],
        [0, 1],
      ].map(([x, y]) => new Vector3(x, y, 0)),
    );
    expect([...(index?.array ?? [])]).toEqual([0, 1, 2, 2, 1, 3]);
  });

  it('lets them lean every way, as far as each other, and grow to every length', () => {
    const wild = planted(MANY).getAttribute('wild');
    const lean = rows(wild);
    const long = lean.map((_, at) => wild.getW(at));

    for (const way of ['x', 'y', 'z'] as const) {
      const leans = lean.map((each) => each[way]);
      expect(Math.min(...leans)).toBeCloseTo(-1, 1);
      expect(Math.max(...leans)).toBeCloseTo(1, 1);
    }
    expect(middleOf(lean)).toBeLessThan(0.1);
    expect(Math.min(...long)).toBeCloseTo(0, 1);
    expect(Math.max(...long)).toBeCloseTo(1, 1);
  });

  it('plants the same hairs each time, and no two alike', () => {
    const [once, again] = [planted(MANY), planted(MANY)].map((hairs) =>
      [...hairs.getAttribute('wild').array].map((number) => number.toFixed(5)),
    );

    expect(once).toEqual(again);
    expect(new Set(once).size).toBeGreaterThan(4 * MANY * 0.97);
  });
});

describe('FurBall', () => {
  it('draws as many hairs as it is asked for, without planting them again', () => {
    const ball = new FurBall(MANY);
    const [, hairs] = partsOf(ball);
    const before = hairs?.geometry;

    ball.groom({ hairs: 42, long: 0.2, comb: 0.5, tufts: 1 });

    expect(before).toMatchObject({ instanceCount: 42 });
    expect(rows(before?.getAttribute('root') ?? expect.unreachable('it is bald'))).toHaveLength(
      MANY,
    );
  });

  it('grows, combs and gathers them, and tells the skin too', () => {
    const ball = new FurBall(MANY);

    ball.groom({ hairs: MANY, long: 0.2, comb: 0.5, tufts: 1 });

    for (const { material } of partsOf(ball)) {
      expect(material.uniforms).toMatchObject({
        uLong: { value: 0.2 },
        uComb: { value: 0.5 },
        uTufts: { value: 1 },
      });
    }
  });

  it('wears the six colours of the ring, on a skin that the hairs grow from', () => {
    const [skin] = partsOf(new FurBall(MANY));

    skin?.geometry.computeBoundingSphere();

    expect(skin?.material.uniforms.uColors?.value).toHaveLength(6);
    expect(skin?.geometry.boundingSphere?.radius).toBeCloseTo(1);
  });

  it('is drawn whole when its middle is out of the picture', () => {
    const [, hairs] = new FurBall(MANY).children;

    expect(hairs?.frustumCulled).toBe(false);
  });

  it('gives back the memory of all that it drew', () => {
    const ball = new FurBall(MANY);
    const gone = vi.fn();
    for (const { geometry, material } of partsOf(ball)) {
      geometry.addEventListener('dispose', gone);
      material.addEventListener('dispose', gone);
    }

    ball.dispose();

    expect(gone).toHaveBeenCalledTimes(4);
  });
});
