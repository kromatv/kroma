import { Group } from 'three';
import { FOOT_NAMES } from '../anatomy/anatomy';
import type { Stance } from '../move/pose';
import { Shadow } from '../skin/shadow';

const APART = 0.099;
const FOOT_DEPTH = 0.04;

/** A shadow is gone when what casts it is this far from the ground. */
const FADES = 0.09;

/** From 1, on the ground, to 0. There is none under a foot that hangs over an edge. */
function nearTheGround(lift: number): number {
  return lift < 0 ? 0 : Math.max(0, 1 - lift / FADES);
}

function footShadow(x: number): Shadow {
  const shadow = new Shadow(0.115, 0.135);
  shadow.position.x = x;
  shadow.position.z = FOOT_DEPTH;
  return shadow;
}

/** What tells the eye that a Kromie stands on the ground: the shadow of its body, and under each
 *  foot a darker one that fades as the foot leaves. */
export class FootShadows {
  readonly ground = new Group();
  readonly #body = new Shadow(0.42, 0.25);
  readonly #feet = { footL: footShadow(APART), footR: footShadow(-APART) };

  constructor() {
    this.ground.name = 'shadows';
    this.ground.add(this.#body, this.#feet.footL, this.#feet.footR);
  }

  follow({ shift, rise, tilt, feet }: Stance): void {
    this.#body.position.x = shift - 0.004 * tilt;
    this.#body.material.opacity = 0.5 - 2 * rise;
    for (const name of FOOT_NAMES) {
      this.#feet[name].material.opacity = 0.85 * nearTheGround(feet[name].lift);
    }
  }

  dispose(): void {
    this.#body.material.dispose();
    this.#feet.footL.material.dispose();
    this.#feet.footR.material.dispose();
  }
}
