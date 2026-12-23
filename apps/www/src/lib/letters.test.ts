import { describe, expect, it } from 'vitest';
import { lettersOf } from './letters.ts';

describe('lettersOf', () => {
  it('counts the longest word of a title', () => {
    expect(lettersOf('Dein eigener Streamingdienst')).toBe(15);
  });

  it('never makes a title larger than one of six letters', () => {
    expect(lettersOf('Add it')).toBe(6);
  });

  it('counts a Korean letter as nearly two', () => {
    expect(lettersOf('화면이나타나요 KROMA')).toBeCloseTo(13.3);
  });

  it('keeps a short title with no space on one line', () => {
    expect(lettersOf('お困りですか？')).toBeCloseTo(13.3);
  });

  it('lets a long one break wherever it must', () => {
    expect(lettersOf('すべての画面にKROMAを')).toBe(6);
  });
});
