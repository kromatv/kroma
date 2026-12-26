import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FILM } from './film.fixture';
import { readMoment, secondAt } from './moment';
import { packFilm } from './pack';

const common = path.join(import.meta.dirname, '../common');
const build = mkdtempSync(path.join(tmpdir(), 'kroma-film-'));
const reader = path.join(build, 'film');

execFileSync('/usr/bin/c++', [
  '-std=c++20',
  '-Wall',
  '-Wextra',
  '-o',
  reader,
  path.join(common, 'Film.cpp'),
  path.join(common, 'test/FilmTest.cpp'),
]);

function read(bytes: Uint8Array, ...seconds: number[]): string[] {
  const file = path.join(build, 'film.bytes');
  writeFileSync(file, bytes);
  return execFileSync(reader, [file, ...seconds.map(String)], { encoding: 'utf8' })
    .trim()
    .split('\n');
}

describe('a packed film', () => {
  it('is read whole by the players of the devices', () => {
    expect(read(packFilm(FILM))).toEqual([
      'film 4 1 3 1 15',
      'program sky-vs sky-fs',
      'program door-vs door-fs',
      'body 9 3 aAt=2 aTone=1',
      'picture 8 4 0 0 0',
      'picture 1 1 1 1 4',
      'step 0 0 0 1 2 0 uGrain=1 uSky=1x1@1',
      'step 1 0 -1 0 4 2 uSmall=0 uDoor=2x1@1',
    ]);
  });

  it('is refused when its end is missing', () => {
    const bytes = packFilm(FILM);

    expect(read(bytes.subarray(0, bytes.length - 4))).toEqual(['refused']);
  });

  it('is refused when a step reads past the numbers of a moment', () => {
    const [first] = FILM.steps;
    const numbers = [{ name: 'uSky', size: 2, count: 1, from: 2 }];
    const steps = first ? [{ ...first, numbers }] : [];

    expect(read(packFilm({ ...FILM, steps }))).toEqual(['refused']);
  });

  it('shows the same second and the same numbers on a device as in a browser', () => {
    const played = [
      [0.5, 9],
      [2.3, 9],
      [2.9, 2.2],
      [3.5, 1],
    ] as const;

    const lines = read(packFilm(FILM), ...played.flat());

    const now = new Float32Array(FILM.stride);
    const expected = played.map(([seconds, freed]) => {
      const second = secondAt(FILM.rest, seconds, freed);
      readMoment(FILM, second, now);
      return [second, ...now].map((number) => expect.closeTo(number, 3));
    });
    expect(lines.map((line) => line.split(' ').map(Number))).toEqual(expected);
  });
});
