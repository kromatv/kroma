import { expect, it } from 'vitest';
import { strokeOf, withStroke } from './glyph';
import { BELL } from './icon-design.fixture';

const twoLines = (first: string, second: string) => ({
  ...BELL,
  body: `<path stroke-width="${first}"/><path stroke-width="${second}"/>`,
});

it('reads the one thickness a drawing has', () => {
  expect(strokeOf(BELL)).toBe(2);
  expect(strokeOf(twoLines('1.5', '1.5'))).toBe(1.5);
});

it('reads none when there are no lines, several thicknesses or letters', () => {
  expect(strokeOf({ ...BELL, body: '<path d="M0 0"/>' })).toBeNull();
  expect(strokeOf(twoLines('1', '2'))).toBeNull();
  expect(strokeOf({ kind: 'letters', text: 'K', weight: '700' })).toBeNull();
});

it('sets every line to one thickness', () => {
  expect(withStroke(twoLines('1', '2'), 1.25).body).toBe(twoLines('1.25', '1.25').body);
});
