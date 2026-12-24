import { Box3, type Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { BEHIND, lampsOnThings } from './behind';
import { FurMaterial } from './fur.material';
import { groomed } from './groom';
import { lighten } from './levels';
import type { Look } from './look.context';
import { SkinMaterial } from './skin.material';
import { thin } from './thin';

/** Hairs on a part this wide or wider, in metres, and on a smaller one. */
const WIDE = 0.15;
const ON_A_CUFF = 16_000;
const ON_A_POMPOM = 5200;

const SEEN_THROUGH = 0.55;

const DYE = /* glsl */ `
uniform vec3 uDye;

vec3 dye(vec3 rest, float onRing) {
  return uDye;
}
`;

function fluffOf(color: Color, lamps: number) {
  const uniforms = { uDye: { value: color }, ...lampsOnThings(lamps) };
  return {
    fur: new FurMaterial({ name: 'fluff', length: 0.017, wide: 0.0006, dye: DYE, uniforms }),
    skin: new SkinMaterial(uniforms, DYE),
  };
}

function hairsOn({ geometry }: Mesh): number {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox ?? new Box3();
  return max.x - min.x > WIDE ? ON_A_CUFF : ON_A_POMPOM;
}

const EDGE = /* glsl */ `
outgoingLight = 1.18 * outgoingLight + 0.012;
outgoingLight += (0.7 * diffuseColor.rgb + 0.3) * 1.3 * behind(normal, normalize(vViewPosition));
#include <opaque_fragment>
`;

/** Cloth and card do not reflect the room that gold and glass do. */
function matte(shiny: MeshStandardMaterial, lamps: number): MeshStandardMaterial {
  const material = shiny.clone();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lampsOnThings(lamps));
    shader.fragmentShader = `${BEHIND}${shader.fragmentShader}`
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <opaque_fragment>', EDGE);
  };
  material.customProgramCacheKey = () => 'kromie-matte';
  return material;
}

function isMatte({ metalness, roughness }: MeshStandardMaterial): boolean {
  return metalness < 0.5 && roughness > 0.45;
}

/** The coloured film of 3D glasses. What sunglasses are made of hides the eyes. */
function isTinted({ name, color }: MeshStandardMaterial): boolean {
  return name === 'lens' && Math.max(color.r, color.g, color.b) > 0.5;
}

function plush(part: Mesh, color: Color, { lamps }: Look): void {
  const { fur, skin } = fluffOf(color, lamps);
  const grown = new Mesh(groomed(part.geometry, hairsOn(part)), fur);
  grown.frustumCulled = false;
  part.material = skin;
  part.add(grown);
  thin(grown);
}

function finish(part: Mesh, material: MeshStandardMaterial, look: Look): void {
  if (material.name === 'fluff') {
    plush(part, material.color, look);
  } else if (isTinted(material)) {
    material.transparent = true;
    material.opacity = SEEN_THROUGH;
  } else if (isMatte(material)) {
    part.material = matte(material, look.lamps);
  }
}

/** Finishes the parts of an accessory: fur on the ones whose material is called `fluff`, such as
 *  a pompom or a cuff, and no reflections on cloth. */
export function finished(model: Object3D, look: Look): Object3D {
  const parts: Mesh[] = [];
  model.traverse((part) => {
    if (part instanceof Mesh) {
      parts.push(part);
    }
  });
  for (const part of parts) {
    lighten(part);
    if (part.material instanceof MeshStandardMaterial) {
      finish(part, part.material, look);
    }
  }
  return model;
}
