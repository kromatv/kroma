import { type Color, Group, Mesh, PlaneGeometry, PointLight } from 'three';
import { REACH, ScreenGlow } from '#site/lib/devices/screen-glow';
import { vivid } from '#site/lib/devices/vivid';

const SCREEN = { wide: 1.9, tall: 1.069, round: 0 } as const;

/** Metres before the screen, for a light that reaches the side of the sofa that is seen. */
const BEFORE = 0.8;

/** What the television of the living room throws on those who are on the sofa, and in the air. */
export class TelevisionAtHome extends Group {
  readonly #glow = new ScreenGlow(SCREEN);
  readonly #lamp = new PointLight('#000000', 14, 5, 1.6);

  constructor() {
    super();
    const beyond = REACH * SCREEN.tall;
    const air = new Mesh(new PlaneGeometry(SCREEN.wide + beyond, SCREEN.tall + beyond), this.#glow);
    air.position.z = 0.03;
    air.renderOrder = 3;
    this.#lamp.position.z = BEFORE;
    this.position.set(-0.2, 1.2, -1.648);
    this.add(air, this.#lamp);
  }

  /** Takes the light of the film that is on. */
  step(film: Color): void {
    this.#glow.shine(film, 1.3);
    vivid(film, this.#lamp.color);
  }
}
