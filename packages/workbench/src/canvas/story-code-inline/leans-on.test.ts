import { describe, expect, it } from 'vitest';
import { leansOn } from './leans-on';

describe('leansOn', () => {
  it('finds a name wherever it stands as a word of its own', () => {
    expect(leansOn('a + 1', ['a'])).toBe(true);
    expect(leansOn('1 + a', ['a'])).toBe(true);
    expect(leansOn('props.size', ['props'])).toBe(true);
    expect(leansOn('data + a', ['a'])).toBe(true);
    expect(leansOn('b', ['a', 'b'])).toBe(true);
  });

  it('takes no part of a longer word, and no property, for the name', () => {
    expect(leansOn('data', ['a'])).toBe(false);
    expect(leansOn('ab', ['a'])).toBe(false);
    expect(leansOn('$a', ['a'])).toBe(false);
    expect(leansOn('a$', ['a'])).toBe(false);
    expect(leansOn('props.a', ['a'])).toBe(false);
  });

  it('counts a spread as leaning on what the source never names', () => {
    expect(leansOn('...rest', [])).toBe(true);
    expect(leansOn('rest', [])).toBe(false);
  });
});
