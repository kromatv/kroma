import { describe, expect, it } from 'vitest';
import { notesFor } from './notes-for.ts';

describe('notesFor', () => {
  it('gives a message every note about it, the widest first and its own last', () => {
    const notes = new Map([
      ['p.play', 'A verb.'],
      ['*', 'Informal.'],
      ['p.', 'The player.'],
      ['q.', 'No.'],
    ]);

    expect(notesFor(notes, 'p.play')).toEqual(['Informal.', 'The player.', 'A verb.']);
  });

  it('has no note for a message nobody wrote about', () => {
    expect(notesFor(new Map([['q.', 'No.']]), 'p.play')).toEqual([]);
  });
});
