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

  it('wears the six colours of the ring', () => {
    const [skin] = partsOf(new FurBall(MANY));

    expect(skin?.material.uniforms.uColors?.value).toHaveLength(6);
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
