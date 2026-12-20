import { describe, expect, it } from 'vitest';
import { isRoomFull } from './room-size';

const invited = (count: number) => Array.from({ length: count }, (_, at) => `u-${at}`);

describe('isRoomFull', () => {
  it('is full once seven people are invited beside the one starting', () => {
    expect(isRoomFull(invited(7))).toBe(true);
  });

  it('has room while six are invited', () => {
    expect(isRoomFull(invited(6))).toBe(false);
  });
});
