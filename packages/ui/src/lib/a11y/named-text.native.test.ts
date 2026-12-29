import { describe, expect, it } from 'vitest';
import { namedText } from './named-text';

describe('a short text read by another name on a phone', () => {
  it('is one stop for a screen reader, and stays a text', () => {
    expect(namedText('Rated 12')).toEqual({
      accessible: true,
      accessibilityRole: 'text',
      accessibilityLabel: 'Rated 12',
    });
  });
});
