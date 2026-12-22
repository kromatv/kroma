import { describe, expect, it } from 'vitest';
import { typedCount, typedNumber } from './typed-number';

describe('a number typed in a field', () => {
  it('is read past the blanks around it', () => {
    expect(typedNumber(' 12.5 ')).toBe(12.5);
    expect(typedCount(' 8 ')).toBe(8);
  });

  it('takes a comma for its decimals', () => {
    expect(typedNumber('1,5')).toBe(1.5);
    expect(typedCount('1,5')).toBe(1.5);
  });

  it('is nothing while the field is blank', () => {
    expect(typedNumber('  ')).toBeNull();
    expect(typedCount('')).toBeNull();
  });

  it('stands apart from a word, unless a word counts as nothing', () => {
    expect(typedNumber('two')).toBeNaN();
    expect(typedCount('two')).toBeNull();
  });

  it('is never without an end when it counts something', () => {
    expect(typedCount('Infinity')).toBeNull();
  });
});
