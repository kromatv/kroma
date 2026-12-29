import { describe, expect, it } from 'vitest';
import { openingFilter, type SoundMaker } from './opening-filter';

const STORE = {
  getItem: (key: string) => (key === 'kroma.audioFilter' ? 'night' : null),
  setItem: () => undefined,
  removeItem: () => undefined,
};

const opens = (maker: SoundMaker) => openingFilter(STORE, maker);

describe('the sound mode a title opens with', () => {
  it('is the stored one where the engine draws on a plane of its own', () => {
    expect(opens({ surface: 'avplay', hasKv1: false })).toBe('night');
    expect(opens({ surface: 'mpv', hasKv1: false })).toBe('night');
    expect(opens({ surface: 'vlc', hasKv1: true })).toBe('night');
  });

  it('is the stored one in the player of the platform only where KV1 makes the sound', () => {
    expect(opens({ surface: 'video', hasKv1: true })).toBe('night');
    expect(opens({ surface: 'video', hasKv1: false })).toBe('off');
  });
});
