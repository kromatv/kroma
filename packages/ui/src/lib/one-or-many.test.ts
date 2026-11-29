import { describe, expect, it, vi } from 'vitest';
import { reportOneOrMany } from './one-or-many';

describe('reportOneOrMany', () => {
  it('hands a multiple caller a copy of the whole list', () => {
    const onValueChange = vi.fn();
    const next = ['a', 'b'];

    reportOneOrMany({ multiple: true, onValueChange }, next, 'details');

    expect(onValueChange).toHaveBeenCalledWith(['a', 'b'], 'details');
    expect(onValueChange.mock.calls[0]?.[0]).not.toBe(next);
  });

  it('hands a single caller the first value', () => {
    const onValueChange = vi.fn();

    reportOneOrMany({ onValueChange }, ['a', 'b'], 'details');

    expect(onValueChange).toHaveBeenCalledWith('a', 'details');
  });

  it('hands a single caller an empty string when nothing is left', () => {
    const onValueChange = vi.fn();

    reportOneOrMany({ multiple: false, onValueChange }, [], 'details');

    expect(onValueChange).toHaveBeenCalledWith('', 'details');
  });

  it('does nothing without a listener', () => {
    expect(() => reportOneOrMany({ multiple: true }, ['a'], 'details')).not.toThrow();
  });
});
