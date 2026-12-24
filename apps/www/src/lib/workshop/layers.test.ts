import { Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { LAYERS, undress } from './layers';

function part(name: string): Mesh {
  const mesh = new Mesh(undefined, new MeshStandardMaterial());
  mesh.name = name;
  return mesh;
}

function lines(of?: Mesh): boolean {
  return of?.material instanceof MeshStandardMaterial && of.material.wireframe;
}

function isFaint(of?: Mesh): boolean {
  const material = of?.material;
  return material instanceof MeshStandardMaterial && material.transparent && material.opacity < 0.5;
}

function dressed() {
  const [fur, face, hairs, hat] = ['fur', 'face', 'hairs', 'Cap'].map(part);
  const parts = { fur, face, hairs, hat };
  const kromie = new Group().add(...Object.values(parts).filter((each) => each !== undefined));
  return {
    kromie,
    faint: () => [fur, face, hat].map(isFaint),
    seen: () => ({
      lines: [lines(fur), lines(face)],
      hairs: hairs?.visible,
      hat: [lines(hat), hat?.visible],
    }),
  };
}

describe('undress', () => {
  it.each([
    ['bones', true, false],
    ['mesh', true, false],
    ['skin', false, false],
    ['fur', false, true],
    ['light', false, true],
  ] as const)('goes up to the %s', (upTo, isLines, hasHairs) => {
    const { kromie, seen } = dressed();

    undress(kromie, upTo);

    expect(seen()).toEqual({ lines: [isLines, isLines], hairs: hasHairs, hat: [false, true] });
  });

  it('leaves the model faint around the bones, and only there', () => {
    const { kromie, faint } = dressed();

    undress(kromie, 'bones');
    expect(faint()).toEqual([true, true, false]);

    undress(kromie, 'mesh');
    expect(faint()).toEqual([false, false, false]);
  });

  it('puts everything back on the way up again', () => {
    const { kromie, seen } = dressed();
    const whole = seen();

    for (const layer of LAYERS) {
      undress(kromie, layer);
    }

    expect(seen()).toEqual(whole);
  });
});
