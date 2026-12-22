import { describe, expect, it } from 'vitest';
import { itemPlayLabel } from './play-label';

const t = (key: string, vars?: Record<string, string | number>) =>
  [key, ...Object.values(vars ?? {})].join(' ');

describe('what Play says on a film', () => {
  it('names the television it lands on, wherever the film stands', () => {
    expect(itemPlayLabel(t, { device: 'Living room', resumeSec: 90 })).toBe(
      'cast.playOn Living room',
    );
  });

  it('says where it picks up, from the first second on', () => {
    expect(itemPlayLabel(t, { device: undefined, resumeSec: 1 })).toBe('player.resumeAt 0:01');
  });

  it('says play alone for a film not started', () => {
    expect(itemPlayLabel(t, { device: undefined, resumeSec: 0 })).toBe('player.play');
  });
});
