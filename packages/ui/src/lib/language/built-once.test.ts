import { describe, expect, it, vi } from 'vitest';
import { builtOnce } from './built-once';

describe('builtOnce', () => {
  it('builds each key a single time', () => {
    const build = vi.fn((key: string) => ({ key }));
    const formatFor = builtOnce(build);

    const first = formatFor('fr');

    expect(formatFor('fr')).toBe(first);
    expect(formatFor('en')).toEqual({ key: 'en' });
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('answers null for a key the engine refuses, without asking it again', () => {
    const build = vi.fn(() => {
      throw new RangeError('unsupported');
    });
    const formatFor = builtOnce(build);

    expect(formatFor('fr')).toBeNull();
    expect(formatFor('fr')).toBeNull();
    expect(build).toHaveBeenCalledTimes(1);
  });
});
