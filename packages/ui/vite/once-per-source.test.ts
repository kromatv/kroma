import { describe, expect, it, vi } from 'vitest';
import { oncePerSource } from './once-per-source.ts';

describe('oncePerSource', () => {
  it('works on a module once while its source stays the same', () => {
    const compute = vi.fn((source: string, id: string) => ({ text: `${id}:${source}` }));
    const once = oncePerSource(compute);

    const first = once('a', 'row.tsx');

    expect(once('a', 'row.tsx')).toBe(first);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('works on it again once its source changed, and on every module apart', () => {
    const once = oncePerSource((source, id) => `${id}:${source}`);

    expect(once('a', 'row.tsx')).toBe('row.tsx:a');
    expect(once('b', 'row.tsx')).toBe('row.tsx:b');
    expect(once('a', 'card.tsx')).toBe('card.tsx:a');
    expect(once('a', 'row.tsx')).toBe('row.tsx:a');
  });

  it('keeps an answer that is nothing', () => {
    const compute = vi.fn(() => null);
    const once = oncePerSource(compute);

    once('a', 'row.tsx');
    once('a', 'row.tsx');

    expect(compute).toHaveBeenCalledTimes(1);
  });
});
