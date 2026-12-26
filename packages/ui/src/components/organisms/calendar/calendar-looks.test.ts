import { expect, it } from 'vitest';
import { pickedOf } from './calendar-looks';

it('draws a span with one end only as that day', () => {
  const picked = pickedOf({ value: ['2026-11-12'], range: true, anchor: null, cursor: null });

  expect(picked.span).toEqual(['2026-11-12', '2026-11-12']);
});
