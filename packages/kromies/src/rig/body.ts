import { type Material, Mesh, type Object3D } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { KromieName } from '../anatomy/who';
import type { Shown } from '../move/actor';
import { FaceMaterial } from '../skin/face.material';
import { layered, THICK } from '../skin/layers';
import { PlushMaterial } from '../skin/plush.material';
import { FootShadows } from './foot-shadows';
import { poseBones } from './pose-bones';
import { partOf, type Skeleton, skeletonOf } from './skeleton';

function dress(part: Object3D, material: Material): Mesh | null {
  if (!(part instanceof Mesh)) {
    return null;
  }
  part.material = material;
  return part;
}

function grow(fur: Mesh | null, layers: number): void {
  if (fur) {
    fur.geometry = layered(fur.geometry, layers);
    fur.frustumCulled = false;
  }
}

/** One Kromie's own copy of the model: its bones, its plush, its face and its shadow. */
export class Body {
  /** Stands on the ground and never moves. What it puts down goes here. */
  readonly figure: Object3D;
  /** Carries what it wears and what it holds. */
  readonly head: Object3D;
  readonly #skeleton: Skeleton;
  readonly #plush: PlushMaterial;
  readonly #face: FaceMaterial;
  readonly #shadows = new FootShadows();

  constructor(model: Object3D, who: KromieName, layers = THICK) {
    this.figure = clone(model);
    this.#plush = new PlushMaterial(who);
    this.#face = new FaceMaterial(who);
    this.#skeleton = skeletonOf(this.figure);
    this.head = this.#skeleton.head;
    dress(partOf(this.figure, 'face'), this.#face);
    grow(dress(partOf(this.figure, 'fur'), this.#plush), layers);
    this.figure.add(this.#shadows.ground);
  }

  show({ pose, feeling }: Shown): void {
    poseBones(this.#skeleton, pose);
    this.#shadows.follow(pose);
    this.#face.feel(feeling);
  }

  dispose(): void {
    this.#plush.dispose();
    this.#face.dispose();
    this.#shadows.dispose();
  }
}
