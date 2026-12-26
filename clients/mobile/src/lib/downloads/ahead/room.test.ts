import { describe, expect, it } from 'vitest';
import { memoryStore } from './memory-store.fixture';
import { aheadRoom, keepAheadRoom, roomInBytes, toAheadRoom } from './room';

const GB = 1024 ** 3;

describe('the room given to what the phone downloads by itself', () => {
  it('is none until one is chosen, and none again once turned off', () => {
    const store = memoryStore();

    const before = aheadRoom(store);
    keepAheadRoom(store, 20);
    const chosen = aheadRoom(store);
    keepAheadRoom(store, 0);

    expect([before, chosen, aheadRoom(store)]).toEqual([0, 20, 0]);
    expect(store.kept.size).toBe(0);
  });

  it.each(['7', 'much', '', null, undefined])('reads %s as none', (kept) => {
    expect(toAheadRoom(kept)).toBe(0);
  });

  it('is none where the device keeps nothing', () => {
    keepAheadRoom(null, 5);

    expect(aheadRoom(null)).toBe(0);
  });
});

describe('roomInBytes', () => {
  it('is the choice on a phone with space to spare', () => {
    expect(roomInBytes(10, { held: 0, free: 100 * GB })).toBe(10 * GB);
  });

  it('counts what its titles take already as theirs, and leaves two gigabytes free', () => {
    expect(roomInBytes(10, { held: 3 * GB, free: 4 * GB })).toBe(5 * GB);
  });

  it('is nothing on a full phone', () => {
    expect(roomInBytes(10, { held: 0, free: GB })).toBe(0);
  });
});
