import { expect, it } from 'vitest';
import { drawnGlyph } from './glyph';
import { Letters } from './icon-design';
import { CAPITAL, OUTLINES } from './letters.gen';

const letters = (text: string) => drawnGlyph({ kind: 'letters', text, weight: '700' });

it('draws letters as outlines, side by side', () => {
  const [width = 0, outline = ''] = OUTLINES['700'].K ?? [];

  const { body } = letters('KA');

  expect(body).toContain(`<path transform="translate(0 0)" d="${outline}"/>`);
  expect(body).toContain(`<path transform="translate(${width} 0)"`);
});

it('centres one letter in a square, on the middle of its capitals', () => {
  const [width = 0] = OUTLINES['700'].K ?? [];

  const [left, top, across, down] = letters('K').box;

  expect([across, down]).toEqual([1000, 1000]);
  expect(left + across / 2).toBeCloseTo(width / 2);
  expect(top + down / 2).toBeCloseTo(-CAPITAL / 2);
});

it('grows the square to hold three wide letters', () => {
  const [, , across, down] = letters('WWW').box;

  expect(across).toBeGreaterThan(1000);
  expect(down).toBe(across);
});

it('leaves no room for a character it has no outline of', () => {
  const [width = 0] = OUTLINES['700'].K ?? [];
  const [, second = ''] = OUTLINES['700'].A ?? [];

  const { body, box } = letters('KéA');

  expect(body).toContain(`<path transform="translate(${width} 0)" d="${second}"/>`);
  expect(box).toEqual(letters('KA').box);
});

it.each(['', 'ABCD', 'é', '😀'])('refuses %j as letters', (text) => {
  expect(Letters.safeParse(text).success).toBe(false);
});
