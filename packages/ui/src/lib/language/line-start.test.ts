import { describe, expect, it } from 'vitest';
import { lineStartOf } from './line-start';

describe('lineStartOf in a browser', () => {
  it('keeps a string on the start of a line that runs its own way', () => {
    expect([lineStartOf('de', 'ltr'), lineStartOf('ar', 'rtl')]).toEqual(['start', 'start']);
  });

  it('sends a string read the other way to its own end, where the line starts', () => {
    expect([lineStartOf('ar', 'ltr'), lineStartOf('de', 'rtl')]).toEqual(['end', 'end']);
  });
});
