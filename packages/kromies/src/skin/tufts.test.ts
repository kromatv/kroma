import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { numbers } from './numbers';
import { tuftFrom } from './tufts';

function middleOf(root: Vector3): Vector3 {
  const way = new Vector3();
  tuftFrom(root, way);
  return way.add(root);
}

const ROOT = new Vector3(0.1, 0.1, 0.1);

describe('tuftFrom', () => {
  it('sends hairs that grow side by side to the same tuft', () => {
    const beside = middleOf(new Vector3(0.1005, 0.1, 0.1));

    expect(middleOf(ROOT).distanceTo(beside)).toBeCloseTo(0, 5);
  });

  it('has a tuft close to every hair, on both sides of the middle', () => {
    for (const at of [-0.171, -0.02, 0.043, 0.2]) {
      const way = new Vector3();

      const close = tuftFrom(new Vector3(at, 2 * at, -at), way);

      expect(way.length()).toBeLessThan(0.03);
      expect(close).toBeGreaterThanOrEqual(0);
      expect(close).toBeLessThanOrEqual(1);
    }
  });

  it('sends a hair to the nearest tuft, never to a farther one of the hairs around it', () => {
    const beside = [-0.01, 0.01].flatMap((step) => [
      new Vector3(step),
      new Vector3(0, step),
      new Vector3(0, 0, step),
    ]);
    const chance = numbers(5);

    for (let hair = 0; hair < 200; hair++) {
      const root = new Vector3(chance(), chance(), chance());
      const least = root.distanceTo(middleOf(root)) - 1e-6;
      for (const step of beside) {
        const theirs = middleOf(root.clone().add(step));
        expect(root.distanceTo(theirs)).toBeGreaterThanOrEqual(least);
      }
    }
  });

  it('is closest for a hair in the middle of its tuft', () => {
    expect(tuftFrom(middleOf(ROOT), new Vector3())).toBeCloseTo(1, 2);
  });
});
