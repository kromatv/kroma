import { describe, expect, it } from 'vitest';
import { DEFAULT_STYLE_SCOPE } from '#ui/core/style-scope';
import { sizeFix } from './text-size-fix';

const fixed = (variant: 'body' | 'overlineTv', style?: Parameters<typeof sizeFix>[1]) =>
  sizeFix(variant, style, DEFAULT_STYLE_SCOPE);

describe('sizeFix', () => {
  it('has nothing to fix for a text at the size of its role', () => {
    expect(fixed('body')).toBeNull();
    expect(fixed('body', { opacity: 0.5 })).toBeNull();
    expect(fixed('overlineTv', { fontSize: 23 })).toBeNull();
  });

  it('gives the line height its share of the new size', () => {
    expect(fixed('body', { fontSize: 28 })).toMatchObject({ lineHeight: 43 });
    expect(fixed('body', { fontSize: 28 })).not.toHaveProperty('letterSpacing');
  });

  it('gives the tracking its share of the new size where the role has one', () => {
    expect(fixed('overlineTv', { fontSize: 14 })).toMatchObject({ letterSpacing: 3.08 });
  });

  it('leaves alone what the style states itself', () => {
    expect(fixed('overlineTv', { fontSize: 14, lineHeight: 20 })).not.toHaveProperty('lineHeight');
    expect(fixed('overlineTv', { fontSize: 14, letterSpacing: 1 })).not.toHaveProperty(
      'letterSpacing',
    );
    expect(fixed('overlineTv', { fontSize: 14, lineHeight: 20, letterSpacing: 1 })).toBeNull();
  });

  it('hands out one style per size, so a text repainted keeps the same one', () => {
    expect(fixed('body', { fontSize: 28 })).toBe(fixed('body', { fontSize: 28 }));
    expect(fixed('body', { fontSize: 30 })).not.toEqual(fixed('body', { fontSize: 28 }));
  });
});
