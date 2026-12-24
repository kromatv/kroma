import { describe, expect, it, vi } from 'vitest';
import { Yardstick } from './yardstick';

function clockTaking(...times: number[]) {
  let now = 0;
  let asked = 0;
  return vi.spyOn(performance, 'now').mockImplementation(() => {
    asked += 1;
    now += asked % 2 === 0 ? (times.shift() ?? 9) : 0;
    return now;
  });
}

describe('Yardstick', () => {
  it('says how long its work takes, and keeps the best', () => {
    clockTaking(3, 2, 4);
    const yardstick = new Yardstick();

    const took = [yardstick.now(), yardstick.now(), yardstick.now()];

    expect(took).toEqual([3, 2, 4]);
    expect(yardstick.fastest).toBe(2);
  });

  it('has run a hundred times once it is warm', () => {
    const clock = clockTaking();

    const { fastest } = new Yardstick().warmUp();

    expect(fastest).toBe(9);
    expect(clock).toHaveBeenCalledTimes(200);
  });
});
