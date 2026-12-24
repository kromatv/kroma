import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Uniform,
  Vector3,
} from 'three';
import { TIME } from '#site/lib/scene/time';
import { HAIR, LIGHT, SKIN } from '#site/lib/workshop/fur-ball.glsl';

export const MOST_HAIRS = 60_000;

const TUFTS = 260;

/** How far a hair at the edge of a tuft is from its middle, on a ball of one metre. */
const TUFT_REACH = 0.16;

/** The steps of a row of points that is even however many of them are taken. */
const [STEP_UP, STEP_AROUND] = [0.7548776662466927, 0.5698402909980532];

export interface Groomed {
  hairs: number;
  /** Metres, on a ball with a radius of one. */
  long: number;
  /** How far down the hairs are combed, from 0. */
  comb: number;
  /** How much they lean to the middle of their tuft, from 0. */
  tufts: number;
}

function onTheBall(at: number): Vector3 {
  const up = 1 - 2 * (((at + 0.5) * STEP_UP) % 1);
  const angle = 2 * Math.PI * ((at * STEP_AROUND) % 1);
  const out = Math.sqrt(1 - up * up);
  return new Vector3(out * Math.cos(angle), up, out * Math.sin(angle));
}

/** Numbers from 0 to 1 that look like chance, and are the same every time. */
function chance(at: number): number {
  const wave = 43758.5453 * Math.sin(12.9898 * (at + 1));
  return wave - Math.floor(wave);
}

/** The one of these that is nearest, on the ball. */
function nearest(root: Vector3, middles: readonly Vector3[]): Vector3 {
  let [best, most] = [root, -1];
  for (const middle of middles) {
    const near = middle.dot(root);
    if (near > most) {
      [best, most] = [middle, near];
    }
  }
  return best;
}

function strand(): BufferGeometry {
  const hair = new BufferGeometry();
  const corners = [0, 0, 0, -1, 0.4, 0, 1, 0.4, 0, 0, 1, 0];
  hair.setAttribute('position', new Float32BufferAttribute(corners, 3));
  hair.setIndex([0, 1, 2, 2, 1, 3]);
  return hair;
}

/** How it leans of its own, on three axes, and how long it is, from 0 to 1. */
function wildOf(hair: number): number[] {
  const own = (axis: number) => chance(4 * hair + axis);
  return [2 * own(0) - 1, 2 * own(1) - 1, 2 * own(2) - 1, own(3)];
}

/** The way to the middle of its tuft, and how near that is, from 0 to 1. */
function tuftOf(hair: number, middles: readonly Vector3[]): number[] {
  const root = onTheBall(hair);
  const way = nearest(root, middles).clone().sub(root).divideScalar(TUFT_REACH);
  return [...way.toArray(), Math.max(0, 1 - way.length())];
}

/** Hairs on a ball, planted once: where each grows, how it leans, and to which tuft. The first
 *  ones are spread as evenly as all of them. */
export function planted(count: number): InstancedBufferGeometry {
  const middles = Array.from({ length: TUFTS }, (_, at) => onTheBall(at));
  const each = (size: number, of: (hair: number) => number[]) => {
    const values = new Float32Array(size * count);
    for (let hair = 0; hair < count; hair += 1) {
      values.set(of(hair), size * hair);
    }
    return new InstancedBufferAttribute(values, size);
  };
  const hair = strand();
  const hairs = new InstancedBufferGeometry();
  hairs.index = hair.index;
  hairs.setAttribute('position', hair.getAttribute('position'));
  hairs.setAttribute(
    'root',
    each(3, (at) => onTheBall(at).toArray()),
  );
  hairs.setAttribute('wild', each(4, wildOf));
  hairs.setAttribute(
    'tuft',
    each(4, (at) => tuftOf(at, middles)),
  );
  return hairs;
}

/** A ball in the colours of the ring, whose fur a reader grows, combs and gathers in tufts. */
export class FurBall extends Group {
  readonly #long = new Uniform(0);
  readonly #comb = new Uniform(0);
  readonly #tufts = new Uniform(0);
  readonly #hairs: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly #skin: Mesh<SphereGeometry, ShaderMaterial>;

  constructor(most = MOST_HAIRS) {
    super();
    const uniforms = {
      uColors: new Uniform(WHEEL_COLORS.map((color) => new Color(color))),
      uLong: this.#long,
      uWide: new Uniform(0.0065),
      uComb: this.#comb,
      uTufts: this.#tufts,
      uTime: TIME,
    };
    const lit = { uniforms, fragmentShader: LIGHT };
    this.#hairs = new Mesh(
      planted(most),
      new ShaderMaterial({ ...lit, vertexShader: HAIR, side: DoubleSide }),
    );
    this.#hairs.frustumCulled = false;
    this.#skin = new Mesh(
      new SphereGeometry(1, 64, 40),
      new ShaderMaterial({ ...lit, vertexShader: SKIN }),
    );
    this.add(this.#skin, this.#hairs);
  }

  groom({ hairs, long, comb, tufts }: Groomed): void {
    this.#hairs.geometry.instanceCount = hairs;
    this.#long.value = long;
    this.#comb.value = comb;
    this.#tufts.value = tufts;
  }

  dispose(): void {
    for (const { geometry, material } of [this.#hairs, this.#skin]) {
      geometry.dispose();
      material.dispose();
    }
  }
}
