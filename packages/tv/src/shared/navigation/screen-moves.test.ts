import { describe, expect, it } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import { pushed, stackOf } from '#tv/shared/navigation/nav-stack';
import type { TvRoute } from '#tv/shared/navigation/router';
import {
  comesFrom,
  goesTo,
  isPicture,
  isSection,
  isTitle,
  moveBetween,
} from '#tv/shared/navigation/screen-moves';

const HOME: TvRoute = { name: 'home', params: undefined };
const SEARCH: TvRoute = { name: 'search', params: undefined };
const FILMS: TvRoute = { name: 'grid', params: { kind: 'films' } };
const MOVIE: TvRoute = { name: 'movie', params: { item: mediaItem({ id: 'a', title: 'a' }) } };

const entry = (...routes: TvRoute[]) => routes.reduce(pushed, stackOf([HOME])).top;
const course = (from: TvRoute[], to: TvRoute[]) =>
  moveBetween(entry(...from), entry(...to))?.course;

describe('where the next screen comes from', () => {
  it('is under, for a page further in, and over, for the one behind', () => {
    expect(course([], [MOVIE])).toBe('deeper');
    expect(course([MOVIE], [])).toBe('back');
  });

  it('is the side the section is on in the top bar', () => {
    expect(course([], [FILMS])).toBe('after');
    expect(course([FILMS], [])).toBe('before');
    expect(course([FILMS], [FILMS, SEARCH])).toBe('deeper');
  });

  it('is nowhere for the screen already shown', () => {
    const { top } = stackOf([HOME]);

    expect(moveBetween(top, top)).toBeNull();
  });

  it.each(['after', 'deeper'] as const)(
    'sends the other screen half as far, away from %s',
    (to) => {
      const from = comesFrom(to);

      expect(goesTo(to)).toEqual({ x: -from.x / 2, y: -from.y / 2 });
    },
  );
});

describe('what a move is made with', () => {
  it('is the picture of a title, and not a button', () => {
    expect(isPicture({ left: 0, top: 0, width: 260, height: 390 })).toBe(true);
    expect(isPicture({ left: 0, top: 0, width: 260, height: 140 })).toBe(true);
    expect(isPicture({ left: 0, top: 0, width: 260, height: 72 })).toBe(false);
    expect(isPicture(null)).toBe(false);
  });

  it('tells the sections and the title pages from the rest', () => {
    expect([HOME, FILMS, MOVIE, SEARCH].map(isSection)).toEqual([true, true, false, false]);
    expect([entry(MOVIE), entry()].map(isTitle)).toEqual([true, false]);
  });
});
