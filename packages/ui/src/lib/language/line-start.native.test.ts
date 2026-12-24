import { describe, expect, it } from 'vitest';
import { lineStartOf } from '#ui/lib/language/line-start';

describe('lineStartOf on React Native', () => {
  it('is always the start, which the layout already turns', () => {
    expect([lineStartOf('ar', 'ltr'), lineStartOf('de', 'rtl')]).toEqual(['start', 'start']);
  });
});
