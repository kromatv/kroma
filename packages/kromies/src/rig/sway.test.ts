import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Sway } from './sway';

const REST = new Vector3(0, 0.2, 0);

function swaying() {
  const behind = new Vector3();
  const sway = new Sway(behind);
  sway.follow(REST, 0.016);
  return { behind, sway };
}

describe('Sway', () => {
  it('leaves the hairs behind a body that goes to the right, then lets them catch up', () => {
    const { behind, sway } = swaying();
    const place = new Vector3(0.01, 0.2, 0);

    sway.follow(place, 0.016);
    const early = behind.x;
    sway.follow(place, 1);

    expect(early).toBeLessThan(-0.002);
    expect(behind.x).toBeCloseTo(0, 5);
  });

  it('never pulls them further than a hair can bend', () => {
    const { behind, sway } = swaying();

    sway.follow(new Vector3(5, 0.2, 0), 0.016);

    expect(behind.length()).toBeCloseTo(0.009, 5);
  });
});
