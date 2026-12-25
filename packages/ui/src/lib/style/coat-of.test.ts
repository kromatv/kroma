import { StyleSheet } from 'react-native';
import { describe, expect, it } from 'vitest';
import { styles } from '#ui/core';
import { coatOf } from './coat-of';

const s = styles({
  card: { bg: 'surface1', ':hover': { bg: 'surface2' }, ':press': { opacity: 0.8 } },
  round: { radius: 'sm', ':hover': { radius: 'pill' } },
  still: { p: 4 },
});

const flat = (style: unknown, state: 'hover' | 'press') => StyleSheet.flatten(coatOf(style, state));

describe('coatOf', () => {
  it('reads what a style changes in a state, and nothing it paints at rest', () => {
    expect(flat(s.card, 'hover')).toEqual({ backgroundColor: 'var(--kroma-surface-2)' });
    expect(flat(s.card, 'press')).toEqual({ opacity: 0.8 });
  });

  it('gathers the coats of a list, however deep', () => {
    expect(flat([s.still, [null, s.card], s.round], 'hover')).toEqual({
      backgroundColor: 'var(--kroma-surface-2)',
      borderRadius: 'var(--radius-pill)',
    });
  });

  it('finds none where no state is declared', () => {
    expect(coatOf(s.still, 'hover')).toBeUndefined();
    expect(coatOf({ opacity: 1 }, 'hover')).toBeUndefined();
    expect(coatOf(null, 'hover')).toBeNull();
    expect(coatOf(false, 'hover')).toBeNull();
  });
});
