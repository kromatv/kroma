import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Direction } from './pose';
import { reach } from './reach';

const SHOULDER = [0.251, 0.27, 0.012] as const;

const lengthOf = (part: Direction) => new Vector3(...part).length();

function handOf({ arm, fore }: ReturnType<typeof reach>): Vector3 {
  return new Vector3(...SHOULDER).add(new Vector3(...arm)).add(new Vector3(...fore));
}

describe('reach', () => {
  it('puts the hand where it is asked, without making the arm longer', () => {
    const arm = reach([0.34, 0.3, 0.07]);

    expect(handOf(arm).distanceTo(new Vector3(0.34, 0.3, 0.07))).toBeLessThan(1e-9);
    expect(lengthOf(arm.arm)).toBeCloseTo(0.066, 6);
    expect(lengthOf(arm.fore)).toBeCloseTo(0.064, 6);
  });

  it('bends the elbow down', () => {
    const { arm } = reach([0.34, 0.27, 0.012]);

    expect(arm[1]).toBeLessThan(0);
  });

  it('stretches towards what is too far', () => {
    const hand = handOf(reach([2, 0.27, 0.012]));

    expect(hand.x).toBeCloseTo(0.251 + 0.13, 3);
    expect(hand.y).toBeCloseTo(0.27, 2);
  });
});
