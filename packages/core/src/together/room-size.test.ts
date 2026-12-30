import { describe, expect, it } from 'vitest';
import { isRoomFull, roomPlaces } from './room-size';

const invited = (count: number) => Array.from({ length: count }, (_, at) => `u-${at}`);

describe('isRoomFull', () => {
  it('is full once seven people are invited beside the one starting', () => {
    expect(isRoomFull(invited(7))).toBe(true);
  });

  it('has room while six are invited', () => {
    expect(isRoomFull(invited(6))).toBe(false);
  });

  it('is full once the picks and the people already watching make eight', () => {
    expect(isRoomFull(invited(3), 5)).toBe(true);
  });

  it('has room while the picks and the people already watching make seven', () => {
    expect(isRoomFull(invited(2), 5)).toBe(false);
  });
});

describe('roomPlaces', () => {
  it('leaves seven places beside the one starting', () => {
    expect(roomPlaces()).toBe(7);
  });

  it('leaves the places that the people watching do not take', () => {
    expect(roomPlaces(5)).toBe(3);
  });

  it('leaves none in a room that holds more people than it should', () => {
    expect(roomPlaces(9)).toBe(0);
  });
});
