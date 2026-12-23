import { describe, expect, it } from 'vitest';
import { without } from './without';

describe('the props a component did not read', () => {
  it('are the ones whose names it does not list', () => {
    const left = without({ value: 'Salon', testID: 'name', gap: 4 }, { value: true });

    expect(left).toEqual({ testID: 'name', gap: 4 });
  });

  it('keep a prop named like something every object has', () => {
    expect(without({ toString: 'said' }, { value: true })).toEqual({ toString: 'said' });
  });
});
