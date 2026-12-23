import { Mesh, type Object3D, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { LIMBS, type LimbName } from '../anatomy/anatomy';
import type { KromieName } from '../anatomy/who';
import type { Shown } from '../move/actor';
import { layered } from '../skin/layers';
import { PlushMaterial } from '../skin/plush.material';
import { type Limb, poseBones, type Skeleton } from './pose-bones';

const LAYERS = 20;

function boneOf(model: Object3D, name: string): Object3D {
  const bone = model.getObjectByName(name);
  if (!bone) {
    throw new Error(`The body has no ${name}.`);
  }
  return bone;
}

function limbOf(model: Object3D, name: LimbName): Limb {
  const bone = boneOf(model, name);
  const [x = 0, y = -1, z = 0]: number[] = bone.userData.tip ?? [];
  return { bone, rest: new Vector3(x, y, z).normalize() };
}

/** One Kromie's own copy of the model: its bones, its plush and its face. */
export class Body {
  readonly figure: Object3D;
  readonly head: Object3D;
  readonly #skeleton: Skeleton;
  readonly #plush: PlushMaterial;

  constructor(model: Object3D, who: KromieName) {
    this.figure = clone(model);
    this.head = boneOf(this.figure, 'head');
    this.#plush = new PlushMaterial(who);
    this.#skeleton = {
      head: this.head,
      limbs: new Map(LIMBS.map((name) => [name, limbOf(this.figure, name)])),
    };
    this.#dress(boneOf(this.figure, 'body'));
  }

  #dress(skin: Object3D): void {
    if (skin instanceof Mesh) {
      skin.geometry = layered(skin.geometry, LAYERS);
      skin.material = this.#plush;
      skin.frustumCulled = false;
    }
  }

  show({ pose, feeling }: Shown): void {
    const tall = pose.stretch ?? 1;
    const wide = 1 / Math.sqrt(tall);
    this.figure.scale.set(wide, tall, wide);
    this.figure.position.y = pose.hop ?? 0;
    poseBones(this.#skeleton, pose);
    this.#plush.feel(feeling);
  }

  dispose(): void {
    this.#plush.dispose();
  }
}
