import type { FilmStep, GlFilm } from '@kromatv/gl-film';
import { describe, expect, it } from 'vitest';
import { lightFilm } from './film';
import { LENGTH, OPENS, RESTS } from './score';

const SCREENS = [
  ['a television', 1920, 1080],
  ['a phone', 390, 844],
  ['a phone on its side', 844, 390],
  ['a square', 700, 700],
] as const;

const SCREEN = -1;

const strideOf = ({ layout }: GlFilm['bodies'][number]) =>
  layout.reduce((sum, [, size]) => sum + size, 0);

const sourceOf = (film: GlFilm, { program }: FilmStep) => {
  const source = film.programs[program];
  return `${source?.vertex}${source?.fragment}`;
};

const inOrder = (film: GlFilm, isOwn: (step: FilmStep) => boolean) => film.steps.filter(isOwn);

describe.each(SCREENS)('the brand film on %s', (_, wide, high) => {
  const film = lightFilm(wide, high);

  it('has a number for everything that changes, in each of its moments', () => {
    expect(film.moments.length % film.stride).toBe(0);
    expect(film.moments.length / film.stride / film.rate).toBeGreaterThan(film.seconds);
    expect(film.moments.every(Number.isFinite)).toBe(true);
  });

  it('is made of whole points and triangles that are there', () => {
    for (const body of film.bodies) {
      const points = body.points.length / strideOf(body);
      expect(Number.isInteger(points)).toBe(true);
      expect(points).toBeLessThan(2 ** 16);
      expect(body.index.length % 3).toBe(0);
      expect(body.index.every((corner) => corner < points)).toBe(true);
      expect(body.points.every(Number.isFinite)).toBe(true);
    }
  });

  it('tells its programs only what they ask for, by the name they ask for it', () => {
    for (const step of film.steps) {
      const source = sourceOf(film, step);
      const names = [...step.numbers, ...step.reads.map(([name]) => ({ name }))];
      const attributes = film.bodies[step.body]?.layout ?? [];
      expect(names.filter(({ name }) => !source.includes(name))).toEqual([]);
      expect(attributes.filter(([name]) => !source.includes(`${name};`))).toEqual([]);
      expect(
        step.numbers.every(({ size, count, from }) => from + size * count <= film.stride),
      ).toBe(true);
    }
  });

  it('never reads the picture that it is drawing into, nor one that was not drawn yet', () => {
    const drawn = new Set(film.pictures.flatMap(({ dots }, i) => (dots ? [i] : [])));
    for (const { into, reads } of film.steps) {
      expect(reads.filter(([, picture]) => picture === into || !drawn.has(picture))).toEqual([]);
      drawn.add(into);
    }
  });

  it('ends on the screen, where the wheel is cut out of all that was drawn before it', () => {
    const own = inOrder(film, ({ into }) => into === SCREEN);

    expect(film.steps.at(-1)?.into).toBe(SCREEN);
    expect(own[0]?.isFirst).toBe(true);
    expect(own.map(({ blend }) => blend)).toContain('cut');
  });
});

describe('the clock of the brand film', () => {
  it('breathes from when the logo is at rest to when the wheel opens', () => {
    const { rest, seconds } = lightFilm(1920, 1080);

    expect([rest.from, rest.to, seconds]).toEqual([RESTS, OPENS, LENGTH]);
  });

  it('gives an upright screen a picture that stands up too', () => {
    const [, , upright] = lightFilm(390, 844).pictures;
    const [, , wide] = lightFilm(844, 390).pictures;

    expect(upright && upright.tall > upright.wide).toBe(true);
    expect([upright?.wide, upright?.tall]).toEqual([wide?.tall, wide?.wide]);
  });
});
