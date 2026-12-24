import { describe, expect, it } from 'vitest';
import { railReserve } from './rail-room';

const listed = (titles: number, letters: string) => ({
  titles: Array.from({ length: titles }),
  letters: new Set(letters),
});

describe('railReserve', () => {
  it.each([
    ['md', 48],
    ['lg', 32],
    ['tv', 24],
  ] as const)('keeps room for the rail on a %s page of many titles and letters', (step, room) => {
    expect(railReserve(step, listed(24, 'AB'))).toBe(room);
  });

  it.each([
    ['on a phone', 'base', listed(200, 'ABCD')],
    ['over few titles', 'lg', listed(23, 'ABCD')],
    ['over titles that start alike', 'lg', listed(200, 'A')],
  ] as const)('keeps none %s', (_, step, titles) => {
    expect(railReserve(step, titles)).toBe(0);
  });
});
