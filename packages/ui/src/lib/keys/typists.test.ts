import { Directions } from '@kromatv/spatial-nav';
import { describe, expect, it, vi } from 'vitest';
import { createTypists } from './typists';

function typing(...keys: string[]) {
  const typists = createTypists();
  const typist = vi.fn<(key: string) => void>();
  const leave = typists.join(typist);
  for (const key of keys) {
    typists.type(key);
  }
  return { typists, typist, leave };
}

const heard = (typist: ReturnType<typeof typing>['typist']) => typist.mock.calls.flat();

describe('whoever collects what a keyboard types', () => {
  it('is told the Enter that ends what was typed, once', () => {
    const { typists, typist } = typing('k', 'r');

    const taken = [typists.take(Directions.ENTER), typists.take(Directions.ENTER)];

    expect(taken).toEqual([true, false]);
    expect(heard(typist)).toEqual(['k', 'r', 'Enter']);
  });

  it('leaves OK to the key that is lit while nothing was typed', () => {
    const { typists, typist } = typing();

    const taken = typists.take(Directions.ENTER);

    expect(taken).toBe(false);
    expect(typist).not.toHaveBeenCalled();
  });

  it('leaves OK to the key the arrows went to since', () => {
    const { typists, typist } = typing('k');

    const taken = [typists.take(Directions.DOWN), typists.take(Directions.ENTER)];

    expect(taken).toEqual([false, false]);
    expect(heard(typist)).toEqual(['k']);
  });

  it('is told nothing once it is gone', () => {
    const { typists, typist, leave } = typing('k');

    leave();
    typists.type('r');

    expect(typists.take(Directions.ENTER)).toBe(false);
    expect(heard(typist)).toEqual(['k']);
  });
});
