import { describe, expect, it } from 'vitest';
import { matching } from './matching';

describe('matching', () => {
  it('finds the bracket that closes the one it starts from', () => {
    expect(matching('(a(b)c)d', 0, '(')).toBe(6);
    expect(matching('x{a{b}}', 1, '{')).toBe(6);
  });

  it('counts only the kind of bracket it was asked for', () => {
    expect(matching('({)}', 0, '(')).toBe(2);
  });

  it('reads no bracket inside a string', () => {
    expect(matching(`{")}" + '}'}`, 0, '{')).toBe(11);
  });

  it('finds nothing for a bracket that never closes', () => {
    expect(matching('((a)', 0, '(')).toBe(-1);
    expect(matching('("a)', 0, '(')).toBe(-1);
  });
});
