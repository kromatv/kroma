import type { FilmBlend, FilmBody, FilmPicture, FilmStep, GlFilm } from './film';

const VERSION = 2;

const BLENDS: Record<FilmBlend, number> = { none: 0, over: 1, add: 2, screen: 3, cut: 4 };

type Chunk = Int32Array | Float32Array | Uint8Array;

const whole = (...numbers: readonly number[]): Chunk => Int32Array.from(numbers);
const parts = (...numbers: readonly number[]): Chunk => Float32Array.from(numbers);

function padded(bytes: Uint8Array): Uint8Array {
  const room = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
  room.set(bytes);
  return room;
}

function text(words: string): Chunk[] {
  const letters = new Uint8Array(words.length);
  for (let i = 0; i < words.length; i++) {
    letters[i] = words.charCodeAt(i);
  }
  return [whole(letters.length), padded(letters)];
}

function list<T>(items: readonly T[], pack: (item: T) => Chunk[]): Chunk[] {
  return [whole(items.length), ...items.flatMap(pack)];
}

function bodyOf({ layout, points, index }: FilmBody): Chunk[] {
  const corners = new Uint8Array(index.buffer, index.byteOffset, index.byteLength);
  return [
    ...list(layout, ([name, size]) => [...text(name), whole(size)]),
    whole(points.length),
    points,
    whole(index.length),
    padded(corners),
  ];
}

function pictureOf({ wide, tall, isEndless, isFarToo, dots }: FilmPicture): Chunk[] {
  const bytes = dots ?? new Uint8Array(0);
  return [whole(wide, tall, Number(!!isEndless), Number(!!isFarToo), bytes.length), padded(bytes)];
}

function stepOf(step: FilmStep): Chunk[] {
  const { program, body, into, isFirst, blend, power, reads, numbers } = step;
  return [
    whole(program, body, into, Number(isFirst), BLENDS[blend], power),
    ...list(reads, ([name, picture]) => [...text(name), whole(picture)]),
    ...list(numbers, ({ name, size, count, from }) => [...text(name), whole(size, count, from)]),
  ];
}

function joined(chunks: readonly Chunk[]): Uint8Array {
  const all = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0));
  let at = 0;
  for (const { buffer, byteOffset, byteLength } of chunks) {
    all.set(new Uint8Array(buffer, byteOffset, byteLength), at);
    at += byteLength;
  }
  return all;
}

/** A film in one row of bytes, as `common/Film.cpp` reads it: every number takes four, the lowest first. */
export function packFilm(film: GlFilm): Uint8Array {
  return joined([
    whole(VERSION, film.stride),
    parts(film.seconds, film.rate, film.hardest, film.rest.from, film.rest.to, film.rest.swing),
    whole(film.moments.length),
    film.moments,
    ...list(film.programs, ({ vertex, fragment }) => [...text(vertex), ...text(fragment)]),
    ...list(film.bodies, bodyOf),
    ...list(film.pictures, pictureOf),
    ...list(film.steps, stepOf),
  ]);
}
