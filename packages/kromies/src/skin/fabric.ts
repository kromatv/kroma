import { type Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { FurMaterial } from './fur.material';
import { layered } from './layers';

const MOST = 16;

const DYE = /* glsl */ `
uniform vec3 uDye;

vec3 dye(vec3 rest, float onRing) {
  return uDye;
}
`;

function fluffOf(color: Color): FurMaterial {
  return new FurMaterial({
    name: 'fluff',
    length: 0.022,
    dye: DYE,
    uniforms: { uDye: { value: color } },
  });
}

/** Cloth and card do not reflect the room that gold and glass do. */
function matte(material: MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', '');
  };
  material.customProgramCacheKey = () => 'kromie-matte';
}

function isMatte({ metalness, roughness }: MeshStandardMaterial): boolean {
  return metalness < 0.5 && roughness > 0.45;
}

function finish(part: Mesh, material: MeshStandardMaterial, layers: number): void {
  if (material.name === 'fluff') {
    part.geometry = layered(part.geometry, Math.min(layers, MOST));
    part.material = fluffOf(material.color);
    part.frustumCulled = false;
  } else if (isMatte(material)) {
    matte(material);
  }
}

/** Finishes the parts of an accessory: fur on the ones whose material is called `fluff`, such as
 *  a pompom or a cuff, and no reflections on cloth. */
export function finished(model: Object3D, layers: number): Object3D {
  model.traverse((part) => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
      finish(part, part.material, layers);
    }
  });
  return model;
}
