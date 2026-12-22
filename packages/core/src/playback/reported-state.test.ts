import { describe, expect, it } from 'vitest';
import { reportedState } from './reported-state';

describe('reportedState', () => {
  it('says a film that moves is playing, and one held is paused', () => {
    expect(reportedState({ waiting: false, playing: true })).toBe('playing');
    expect(reportedState({ waiting: false, playing: false })).toBe('paused');
  });

  it('says a film that ran out of data is buffering, whatever its flag says', () => {
    expect(reportedState({ waiting: true, playing: true })).toBe('buffering');
    expect(reportedState({ waiting: true, playing: false })).toBe('buffering');
  });
});
