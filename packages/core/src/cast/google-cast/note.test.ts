import { describe, expect, it } from 'vitest';
import type { Casting } from './casting';
import { castingOfNote, noteOf, readNote } from './note';
import { castItem } from './testing';

const CASTING: Casting = {
  item: castItem(),
  choice: { audioIndex: 1, subtitleIndex: 0 },
  rendition: 0,
  textPending: true,
  rung: 2,
  originSec: 597.5,
  playedAt: null,
  pausedAt: 5,
};

describe('the note a load leaves on the TV', () => {
  it('names the title, where it starts and how it was sent', () => {
    expect(noteOf(CASTING)).toEqual({
      itemId: 'it1',
      originSec: 597.5,
      audioIndex: 1,
      subtitleIndex: 0,
      rung: 2,
    });
  });

  it('names no subtitle for a title sent without one', () => {
    const silent = { ...CASTING, choice: { audioIndex: 1, subtitleIndex: null } };

    expect(noteOf(silent)).not.toHaveProperty('subtitleIndex');
  });

  it('gives the title back as its sender held it, once it plays', () => {
    const { item } = CASTING;

    expect(castingOfNote(item, noteOf(CASTING), 1000)).toEqual({
      ...CASTING,
      textPending: false,
      playedAt: 1000,
      pausedAt: null,
    });
    expect(
      castingOfNote(item, { itemId: 'it1', originSec: 0, audioIndex: 1, rung: 0 }, 1000),
    ).toMatchObject({ choice: { audioIndex: 1, subtitleIndex: null }, rendition: null });
  });

  it('is read from what the TV echoes', () => {
    const note = noteOf(CASTING);

    expect(readNote(note)).toEqual({ itemId: 'it1', note });
  });

  it.each([
    ['a sender from before notes', { itemId: 'it1' }, 'it1'],
    ['another app', { contentId: 'x' }, null],
    ['a TV that echoes nothing', undefined, null],
  ])('is not there for %s', (_who, customData, itemId) => {
    expect(readNote(customData)).toEqual({ itemId, note: null });
  });
});
