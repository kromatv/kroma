import { ItemId, type ProgressEntry } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { seenShare } from './seen-share';

const HOUR = 3_600_000;

const idOf = (season: number, episode: number) => ItemId.parse(`s${season}e${episode}`);

const leftAt = (
  id: ItemId,
  positionMs: number,
  durationMs: number | null = HOUR,
): ProgressEntry => ({
  itemId: id,
  positionMs,
  durationMs,
  updatedAt: '2026-12-28T20:00:00Z',
});

describe('how much of an episode was seen', () => {
  it('is the part played, whole once marked watched, and nothing for one never opened', () => {
    const share = seenShare(
      [leftAt(idOf(1, 1), 900_000), leftAt(idOf(1, 2), 900_000)],
      [idOf(1, 2)],
    );

    expect(share(idOf(1, 1))).toBe(0.25);
    expect(share(idOf(1, 2))).toBe(1);
    expect(share(idOf(1, 3))).toBe(0);
  });

  it('never passes the whole, and is nothing where the length is unknown', () => {
    const share = seenShare([leftAt(idOf(1, 1), 2 * HOUR), leftAt(idOf(1, 2), HOUR, null)], []);

    expect(share(idOf(1, 1))).toBe(1);
    expect(share(idOf(1, 2))).toBe(0);
  });
});
