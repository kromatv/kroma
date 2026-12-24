import { BoxGeometry, Group, Mesh, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { measure } from './measure';

function kromieAt(x: number): Group {
  const place = new Group();
  place.position.x = x;
  place.add(new SkinnedMesh());
  return place;
}

describe('measure', () => {
  it('sees nothing on an empty stage', () => {
    expect(measure(new Group()).isEmpty()).toBe(true);
  });

  it('sees every Kromie where it stands', () => {
    const cast = new Group().add(kromieAt(-1), kromieAt(1));

    const { min, max } = measure(cast);

    expect(min.x).toBeCloseTo(-1.39, 5);
    expect(max.x).toBeCloseTo(1.39, 5);
  });

  it('sees what a Kromie holds', () => {
    const laptop = new Mesh(new BoxGeometry(0.4, 0.3, 0.3));
    laptop.position.x = 0.6;

    const { max } = measure(new Group().add(kromieAt(0), laptop));

    expect(max.x).toBeCloseTo(0.8, 5);
  });

  it('does not step back for what floats by', () => {
    const air = new Group();
    air.userData.floats = true;
    air.add(new Mesh(new BoxGeometry(9, 9, 9)));

    const { max } = measure(new Group().add(kromieAt(0), air));

    expect(max.x).toBeCloseTo(0.39, 5);
  });
});
