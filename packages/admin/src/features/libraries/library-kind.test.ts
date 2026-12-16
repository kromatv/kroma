import { describe, expect, it } from 'vitest';
import { normalizeLibKind } from '#admin/features/libraries/library-kind';

describe('the kind a library is scanned as', () => {
  it.each([
    ['movies', 'movies'],
    ['film', 'movies'],
    ['shows', 'shows'],
    ['tv', 'shows'],
    ['mixed', 'mixed'],
    ['', ''],
    ['music', ''],
  ])('reads %j as %j', (stored, kind) => {
    expect(normalizeLibKind(stored)).toBe(kind);
  });
});
