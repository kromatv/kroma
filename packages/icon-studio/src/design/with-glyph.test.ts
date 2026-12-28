import { expect, it } from 'vitest';
import type { Drawing, Glyph } from './icon-design';
import { BELL, designOf } from './icon-design.fixture';
import { withGlyph } from './with-glyph';

const LETTERS: Glyph = { kind: 'letters', text: 'K', weight: '700' };
const LINES: Drawing = { ...BELL, name: 'tabler:lines', body: '<path stroke-width="1"/>' };
const SHAPE: Drawing = { ...BELL, name: 'tabler:shape', body: '<path d="M1 1"/>' };

it('puts another glyph where the last one was', () => {
  const design = designOf({ glyph: LETTERS, size: 0.3, x: 12, y: -8, turn: 5 });

  expect(withGlyph(design, SHAPE)).toEqual({ ...design, glyph: SHAPE });
});

it('keeps the lines as thick as they were', () => {
  const { glyph } = withGlyph(designOf({ glyph: LINES }), BELL);

  expect(glyph).toMatchObject({ body: BELL.body.replace('"2"', '"1"') });
});

it.each([
  ['letters', LETTERS],
  ['a shape without lines', SHAPE],
  ['lines on a plane of another size', { ...BELL, box: [0, 0, 48, 48] } satisfies Drawing],
])('leaves %s as drawn', (_what, glyph) => {
  expect(withGlyph(designOf({ glyph: LINES }), glyph).glyph).toBe(glyph);
});

it('leaves lines as drawn after a glyph that had none', () => {
  expect(withGlyph(designOf({ glyph: SHAPE }), LINES).glyph).toBe(LINES);
  expect(withGlyph(designOf({ glyph: LETTERS }), LINES).glyph).toBe(LINES);
});

it('goes back to the usual size after a drawing that filled the canvas', () => {
  const whole: Drawing = { ...BELL, name: 'icon.svg', box: [0, 0, 512, 512] };

  const design = withGlyph(designOf({ glyph: whole, size: 1, x: 40, y: 40 }), BELL);

  expect(design).toMatchObject({ size: 0.52, x: 0, y: 0 });
});
