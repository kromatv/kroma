import { describe, expect, it } from 'vitest';
import { fraction, list, read, text, truthy } from './path';

const DATA = { show: { title: 'Dune', seasons: [{ n: 1 }, { n: 2 }] }, half: 0.5, none: null };

describe('a path into the data of a widget', () => {
  it.each([
    ['show.title', 'Dune'],
    ['show.seasons.1.n', 2],
    ['show.seasons.first', undefined],
    ['show.title.length', undefined],
    ['none.title', undefined],
    ['', DATA],
  ])('%j reads %j', (path, found) => {
    expect(read(path, { root: DATA })).toEqual(found);
  });

  it('starts from the item inside a list, and from the root with a leading slash', () => {
    const scope = { root: DATA, item: { n: 7 } };

    expect(read('n', scope)).toBe(7);
    expect(read('/half', scope)).toBe(0.5);
    expect(read('half', scope)).toBeUndefined();
  });
});

describe('what a condition holds as set', () => {
  it.each(['x', 1, -1, [0], {}, true])('%j', (value) => {
    expect(truthy(value)).toBe(true);
  });

  it.each(['', 0, Number.NaN, [], null, undefined, false])('not %j', (value) => {
    expect(truthy(value)).toBe(false);
  });
});

describe('a bound value', () => {
  const scope = { root: DATA };

  it('is written as text when it is a text or a number, and is empty otherwise', () => {
    expect(text('as is', scope)).toBe('as is');
    expect(text({ bind: 'show.title' }, scope)).toBe('Dune');
    expect(text({ bind: 'half' }, scope)).toBe('0.5');
    expect(text({ bind: 'show' }, scope)).toBe('');
  });

  it('is a share between nothing and all of it', () => {
    expect(fraction({ bind: 'half' }, scope)).toBe(0.5);
    expect([fraction(-1, scope), fraction(2, scope)]).toEqual([0, 1]);
    expect(fraction(Number.NaN, scope)).toBe(0);
    expect(fraction({ bind: 'show.title' }, scope)).toBe(0);
  });

  it('is an empty list when it is not one', () => {
    expect(list('show.seasons', scope)).toHaveLength(2);
    expect(list('show', scope)).toEqual([]);
  });
});
