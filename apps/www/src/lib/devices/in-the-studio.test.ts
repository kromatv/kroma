import {
  BoxGeometry,
  DoubleSide,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from 'three';
import { describe, expect, it } from 'vitest';
import { inTheStudio } from './in-the-studio';

describe('inTheStudio', () => {
  it('lets metal reflect the lamps more than plastic does', () => {
    const [metal, plastic] = [1, 0].map((metalness) => new MeshStandardMaterial({ metalness }));
    const model = new Group().add(
      new Mesh(new BoxGeometry(), metal),
      new Mesh(new BoxGeometry(), plastic),
      new Mesh(new BoxGeometry(), new MeshBasicMaterial()),
    );

    const lit = inTheStudio(model);

    expect(lit).toBe(model);
    expect(metal?.envMapIntensity).toBeCloseTo(2.4, 5);
    expect(plastic?.envMapIntensity).toBeCloseTo(1.1, 5);
  });

  it('draws a solid from the outside only', () => {
    const steel = new MeshStandardMaterial({ side: DoubleSide });

    inTheStudio(new Mesh(new BoxGeometry(), steel));

    expect(steel.side).toBe(FrontSide);
  });
});
