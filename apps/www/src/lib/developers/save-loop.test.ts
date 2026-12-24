import { describe, expect, it } from 'vitest';
import { frameAt, framesOf } from './save-loop';

const EDIT = { from: 'Pick', to: 'Go' };

describe('frameAt', () => {
  it('erases the old words, writes the new ones, then shows them in KROMA', () => {
    const frames = Array.from({ length: framesOf(EDIT) }, (_, frame) => frameAt(EDIT, frame));
    const told = frames.map(({ text, isShown }) => (isShown ? `${text}, shown` : text));

    expect([...new Set(told)]).toEqual(['Pick', 'Pic', 'Pi', 'P', '', 'G', 'Go', 'Go, shown']);
  });

  it('writes only between the two', () => {
    expect(frameAt(EDIT, 0).isWriting).toBe(false);
    expect(frameAt(EDIT, 15).isWriting).toBe(true);
    expect(frameAt(EDIT, framesOf(EDIT))).toEqual({ text: 'Go', isWriting: false, isShown: true });
  });
});
