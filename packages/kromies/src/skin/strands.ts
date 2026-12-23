import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

const SIDE = 256;
const ACROSS = 26;
const SHORTEST = 0.45;

interface Strand {
  x: number;
  y: number;
  length: number;
  tint: number;
}

/** The cloth where no fibre is near enough to be seen. */
const BARE = { away: 1, length: SHORTEST, tint: 0 };

let texture: DataTexture | null = null;

/** The same numbers every time, so a Kromie has the same fur on every screen. */
function numbers(): () => number {
  let seed = 7;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function sow(): Strand[] {
  const next = numbers();
  return Array.from({ length: ACROSS * ACROSS }, (_, index) => ({
    x: (index % ACROSS) + next(),
    y: Math.floor(index / ACROSS) + next(),
    length: SHORTEST + (1 - SHORTEST) * next(),
    tint: next(),
  }));
}

function apart(from: number, to: number): number {
  const away = Math.abs(from - to);
  return Math.min(away, ACROSS - away);
}

function wrapped(cell: number): number {
  return (cell + ACROSS) % ACROSS;
}

function around(sown: readonly Strand[], x: number, y: number): Strand[] {
  const near: Strand[] = [];
  for (let step = 0; step < 9; step += 1) {
    const column = wrapped(Math.floor(x) + (step % 3) - 1);
    const row = wrapped(Math.floor(y) + Math.floor(step / 3) - 1);
    near.push(...sown.slice(row * ACROSS + column, row * ACROSS + column + 1));
  }
  return near;
}

function sample(sown: readonly Strand[], x: number, y: number): number[] {
  const { away, length, tint } = around(sown, x, y)
    .map((strand) => ({
      away: Math.hypot(apart(strand.x, x), apart(strand.y, y)),
      length: strand.length,
      tint: strand.tint,
    }))
    .reduce((one, other) => (other.away < one.away ? other : one), BARE);
  return [1 - away, length, tint, 1];
}

function draw(): DataTexture {
  const sown = sow();
  const pixels = Uint8Array.from(
    Array.from({ length: SIDE * SIDE }, (_, index) =>
      sample(sown, ((index % SIDE) * ACROSS) / SIDE, (Math.floor(index / SIDE) * ACROSS) / SIDE),
    )
      .flat()
      .map((value) => Math.round(value * 255)),
  );
  const drawn = new DataTexture(pixels, SIDE, SIDE);
  drawn.wrapS = RepeatWrapping;
  drawn.wrapT = RepeatWrapping;
  drawn.magFilter = LinearFilter;
  drawn.minFilter = LinearMipmapLinearFilter;
  drawn.generateMipmaps = true;
  drawn.anisotropy = 4;
  drawn.needsUpdate = true;
  return drawn;
}

/** A square of plush seen from above, that repeats: how near the closest fibre is, how long it
 *  grows, and its tint. Every Kromie shares it. */
export function strands(): DataTexture {
  texture ??= draw();
  return texture;
}
