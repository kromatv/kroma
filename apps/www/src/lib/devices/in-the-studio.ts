import { FrontSide, Mesh, MeshStandardMaterial, type Object3D } from 'three';

/** Metal lives from what it reflects, a plastic hardly does. */
const PLASTIC = 1.1;
const METAL = 2.4;

/** Lets what a model is made of reflect the lamps of the stage. Models are solid, so nobody sees
 *  them from the inside. */
export function inTheStudio(model: Object3D): Object3D {
  model.traverse((part) => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
      const { metalness } = part.material;
      part.material.side = FrontSide;
      part.material.envMapIntensity = PLASTIC + (METAL - PLASTIC) * metalness;
    }
  });
  return model;
}
