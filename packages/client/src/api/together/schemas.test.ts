import { describe, expect, it } from 'vitest';
import { MessageText, Room, RoomChange, TogetherEvent } from './schemas';

const ANA = { userId: 'u-ana', name: 'Ana' };

const ROOM = {
  id: 'r-1',
  itemId: 'film-1',
  phase: 'playing',
  anchor: { positionMs: 1000, atServerMs: 1_766_229_000_000 },
  seq: 4,
  members: [{ ...ANA, state: 'watching' }],
};

describe('a room from a newer server', () => {
  it('reads a phase it does not know as paused', () => {
    expect(Room.parse({ ...ROOM, phase: 'rewinding' }).phase).toBe('paused');
  });

  it('reads a member state it does not know as watching', () => {
    const members = [{ ...ANA, state: 'casting' }];

    expect(Room.parse({ ...ROOM, members }).members[0]?.state).toBe('watching');
  });

  it('reads a change it does not know as other, which draws no banner', () => {
    expect(RoomChange.parse({ by: ANA, kind: 'rename' }).kind).toBe('other');
  });
});

describe('a room', () => {
  it('refuses a position before the start of the title', () => {
    const anchor = { positionMs: -1, atServerMs: 0 };

    expect(Room.safeParse({ ...ROOM, anchor }).success).toBe(false);
  });
});

describe('a message', () => {
  it('is trimmed', () => {
    expect(MessageText.parse('  on y va  ')).toBe('on y va');
  });

  it('refuses one that is only spaces', () => {
    expect(MessageText.safeParse('   ').success).toBe(false);
  });

  it('refuses one longer than a short line', () => {
    expect(MessageText.safeParse('a'.repeat(201)).success).toBe(false);
  });
});

describe('the together frames', () => {
  it('carry the whole room with the change that made it', () => {
    const frame = { type: 'together.room', room: ROOM, change: { by: ANA, kind: 'pause' } };

    expect(TogetherEvent.parse(frame)).toMatchObject({ change: { kind: 'pause' } });
  });

  it('name the move to another title', () => {
    const frame = { type: 'together.room', room: ROOM, change: { by: ANA, kind: 'watch' } };

    expect(TogetherEvent.parse(frame)).toMatchObject({ change: { kind: 'watch' } });
  });

  it('refuse a reaction there is no icon for', () => {
    const frame = { type: 'together.reaction', roomId: 'r-1', by: ANA, reaction: 'clap' };

    expect(TogetherEvent.safeParse(frame).success).toBe(false);
  });
});
