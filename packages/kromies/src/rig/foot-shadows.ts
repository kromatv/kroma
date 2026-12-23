import { Group } from 'three';
import { FOOT_NAMES, type FootName } from '../anatomy/anatomy';
import type { Pose } from '../move/pose';
import { Shadow } from '../skin/shadow';

const APART = 0.099;
const FOOT_DEPTH = 0.04;

/** A shadow is gone when what casts it is this far from the ground. */
const FADES = 0.09;

const SIDES: Record<FootName, number> = { footL: 1, footR: -1 };

function footShadow(name: FootName): Shadow {
  const shadow = new Shadow(0.115, 0.135);
  shadow.position.x = SIDES[name] * APART;
  shadow.position.z = FOOT_DEPTH;
  return shadow;
}

/** What tells the eye that a Kromie stands on the ground: the shadow of its body, and under each
 *  foot a darker one that fades as the foot leaves. */
export class FootShadows {
  readonly ground = new Group();
  readonly #body = new Shadow(0.42, 0.25);
  readonly #feet = new Map(FOOT_NAMES.map((name) => [name, footShadow(name)]));

  constructor() {
    this.ground.name = 'shadows';
    this.ground.add(this.#body, ...this.#feet.values());
  }

  follow({ shift = 0, rise = 0, tilt = 0, feet }: Pose): void {
    this.#body.position.x = shift - 0.004 * tilt;
    this.#body.material.opacity = 0.5 - 2 * rise;
    for (const [name, shadow] of this.#feet) {
      const lift = feet?.[name]?.lift ?? 0;
      shadow.material.opacity = 0.85 * Math.max(0, 1 - lift / FADES);
    }
  }

  dispose(): void {
    this.#body.material.dispose();
    for (const shadow of this.#feet.values()) {
      shadow.material.dispose();
    }
  }
}
