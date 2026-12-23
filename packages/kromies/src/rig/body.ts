import { type Color, type Material, Mesh, type Object3D, SkinnedMesh } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { KromieName } from '../anatomy/who';
import type { Shown } from '../move/actor';
import { ownColor } from '../skin/behind';
import { FaceMaterial } from '../skin/face.material';
import type { FurMaterial } from '../skin/fur.material';
import { groomed } from '../skin/groom';
import { LOOK } from '../skin/look.context';
import { plushOf } from '../skin/plush';
import type { SkinMaterial } from '../skin/skin.material';
import { FootShadows } from './foot-shadows';
import { poseBones } from './pose-bones';
import { partOf, type Skeleton, skeletonOf } from './skeleton';

function dress(part: Object3D, material: Material): void {
  if (part instanceof Mesh) {
    part.material = material;
  }
}

function grow(skin: Object3D, fur: FurMaterial, count: number): void {
  if (skin instanceof SkinnedMesh) {
    const hairs = new SkinnedMesh(groomed(skin.geometry, count), fur);
    hairs.name = 'hairs';
    hairs.frustumCulled = false;
    skin.frustumCulled = false;
    skin.parent?.add(hairs);
    hairs.bind(skin.skeleton, skin.bindMatrix);
  }
}

/** One Kromie's own copy of the model: its bones, its plush, its face and its shadow. */
export class Body {
  /** Stands on the ground and never moves. What it puts down goes here. */
  readonly figure: Object3D;
  /** Carries what it wears and what it holds. */
  readonly head: Object3D;
  /** The colour of its arms and its feet. */
  readonly color: Color;
  readonly #skeleton: Skeleton;
  readonly #plush: { fur: FurMaterial; skin: SkinMaterial };
  readonly #face: FaceMaterial;
  readonly #shadows = new FootShadows();

  constructor(model: Object3D, who: KromieName, look = LOOK) {
    this.figure = clone(model);
    this.color = ownColor(who);
    this.#plush = plushOf(who, look.lamps);
    this.#face = new FaceMaterial(who, look.lamps);
    this.#skeleton = skeletonOf(this.figure);
    this.head = this.#skeleton.head;
    dress(partOf(this.figure, 'face'), this.#face);
    dress(partOf(this.figure, 'fur'), this.#plush.skin);
    grow(partOf(this.figure, 'fur'), this.#plush.fur, look.hairs);
    this.figure.add(this.#shadows.ground);
  }

  show({ pose, feeling }: Shown): void {
    poseBones(this.#skeleton, pose);
    this.#shadows.follow(pose);
    this.#face.feel(feeling);
  }

  dispose(): void {
    this.#plush.fur.dispose();
    this.#plush.skin.dispose();
    this.#face.dispose();
    this.#shadows.dispose();
  }
}
