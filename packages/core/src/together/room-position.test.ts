import type { RoomPhase } from '@kromatv/client/together';
import { describe, expect, it } from 'vitest';
import { roomPositionMs } from './room-position';

const anchor = { positionMs: 60_000, atServerMs: 1_000_000 };

describe('roomPositionMs', () => {
  it('moves with the server clock while the room plays', () => {
    expect(roomPositionMs({ phase: 'playing', anchor }, 1_002_500)).toBe(62_500);
  });

  it('holds on the anchor until a start set ahead comes', () => {
    expect(roomPositionMs({ phase: 'playing', anchor }, 999_700)).toBe(60_000);
  });

  it.each<RoomPhase>(['paused', 'waiting', 'starting', 'ended'])(
    'holds on the anchor while the room is %s',
    (phase) => {
      expect(roomPositionMs({ phase, anchor }, 1_009_000)).toBe(60_000);
    },
  );
});
