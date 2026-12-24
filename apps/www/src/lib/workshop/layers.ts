import { Mesh, MeshStandardMaterial, type Object3D } from 'three';

/** What a Kromie is made of, each on top of the one before it. */
export const LAYERS = ['bones', 'mesh', 'skin', 'fur', 'light'] as const;

export type Layer = (typeof LAYERS)[number];

const SKIN = new Set(['fur', 'face']);

/** How much is left of the model around its bones. */
const FAINT = 0.25;

function draw(material: MeshStandardMaterial, upTo: Layer): void {
  const isBones = upTo === 'bones';
  material.wireframe = isBones || upTo === 'mesh';
  material.transparent = isBones;
  material.opacity = isBones ? FAINT : 1;
  material.needsUpdate = true;
}

/** Shows a Kromie up to this layer. Its lamps are not its own, so `light` is the same here as
 *  `fur`. */
export function undress(kromie: Object3D, upTo: Layer): void {
  kromie.traverse((part) => {
    if (part.name === 'hairs') {
      part.visible = upTo === 'fur' || upTo === 'light';
    }
    if (
      part instanceof Mesh &&
      SKIN.has(part.name) &&
      part.material instanceof MeshStandardMaterial
    ) {
      draw(part.material, upTo);
    }
  });
}
