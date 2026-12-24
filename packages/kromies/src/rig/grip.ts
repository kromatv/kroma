import { type Object3D, Vector3 } from 'three';
import { blendStances } from '../move/blend';
import { carrying } from '../move/carry';
import type { Hand, Stance } from '../move/pose';
import type { Limb, Skeleton } from './skeleton';

const PER_SECOND = 9;

const other = new Vector3();

function tipOf(arm: Limb, fore: Limb, into: Vector3): Vector3 {
  arm.bone.updateMatrix();
  fore.bone.updateMatrix();
  return into.copy(fore.tip).applyMatrix4(fore.bone.matrix).applyMatrix4(arm.bone.matrix);
}

/** Where a hand is on the head that carries it, or the middle of the two. */
function handOf({ arms }: Skeleton, by: Hand, into: Vector3): Vector3 {
  if (by === 'right') {
    return tipOf(arms.armR, arms.foreR, into);
  }
  tipOf(arms.armL, arms.foreL, into);
  return by === 'left' ? into : into.lerp(tipOf(arms.armR, arms.foreR, other), 0.5);
}

/** What a body holds, and how far its arms are on their way to it. */
export class Grip {
  readonly #things = new Map<Object3D, Hand>();
  #by: Hand = 'left';
  #share: number | null = null;

  /** Puts something in a hand. The answer lets go of it. */
  take(thing: Object3D, by: Hand): () => void {
    this.#things.set(thing, by);
    return () => {
      this.#things.delete(thing);
    };
  }

  /** The pose with its arms round what it holds, `seconds` after the one before. A move that has
   *  something in that hand of its own keeps its arms. */
  reach(pose: Stance, its: Hand | undefined, seconds: number): Stance {
    const [by] = this.#things.values();
    const wanted = by !== undefined && by !== its;
    this.#by = wanted ? by : this.#by;
    const from = this.#share ?? Number(wanted);
    this.#share = from + (Number(wanted) - from) * (1 - Math.exp(-PER_SECOND * seconds));
    return this.#share < 0.001 ? pose : blendStances(pose, carrying(pose, this.#by), this.#share);
  }

  /** Puts each thing where its hand is now. */
  follow(skeleton: Skeleton): void {
    for (const [thing, by] of this.#things) {
      handOf(skeleton, by, thing.position);
    }
  }
}
