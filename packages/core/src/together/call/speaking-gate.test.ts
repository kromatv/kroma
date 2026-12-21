import { describe, expect, it } from 'vitest';
import { SpeakingGate } from './speaking-gate';

const fed = (levels: readonly number[]) => {
  const gate = new SpeakingGate();
  return levels.map((level) => gate.sample(level));
};

describe('SpeakingGate', () => {
  it('opens on the second sample above a whisper', () => {
    expect(fed([0.2, 0.2])).toEqual([null, true]);
  });

  it('does not open on one loud sample alone', () => {
    expect(fed([0.2, 0.01, 0.2])).toEqual([null, null, null]);
  });

  it('closes after six quiet samples in a row', () => {
    expect(fed([0.2, 0.2, 0, 0, 0, 0, 0, 0])).toEqual([
      null,
      true,
      null,
      null,
      null,
      null,
      null,
      false,
    ]);
  });

  it('stays open through a voice between the two levels', () => {
    const levels = [0.2, 0.2, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04];

    expect(fed(levels).at(-1)).toBeNull();
  });
});
