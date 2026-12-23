import { describe, expect, it } from 'vitest';
import { binary, unary } from './operators.ts';
import { Unstatic } from './unstatic.ts';

describe('binary', () => {
  it.each([
    ['+', 9],
    ['-', 5],
    ['*', 14],
    ['/', 3.5],
    ['%', 1],
    ['**', 49],
  ])('computes 7 %s 2', (op, expected) => {
    expect(binary(op, 7, 2)).toBe(expected);
  });

  it('joins a string to whatever stands on its other side', () => {
    expect(binary('+', 'gap-', 4)).toBe('gap-4');
    expect(binary('+', 4, 'px')).toBe('4px');
  });

  it.each([
    ['*', '7', 2],
    ['*', 7, '2'],
    ['+', 7, true],
    ['-', 'a', 'b'],
    ['>', 7, 2],
  ])('refuses %s on %j and %j, naming the operator', (op, a, b) => {
    expect(() => binary(op, a, b)).toThrow(new Unstatic(`the operator ${op}`));
  });
});

describe('unary', () => {
  it('negates anything and signs a number', () => {
    expect(unary('!', 0)).toBe(true);
    expect(unary('!', 'set')).toBe(false);
    expect(unary('-', 4)).toBe(-4);
    expect(unary('+', 4)).toBe(4);
  });

  it.each([
    ['-', '4'],
    ['+', '4'],
    ['~', 4],
  ])('refuses %s on %j, naming the operator', (op, value) => {
    expect(() => unary(op, value)).toThrow(new Unstatic(`the operator ${op}`));
  });
});
