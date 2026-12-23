import { describe, expect, it, vi } from 'vitest';
import { createPadReader } from './pad-reader';

const UP = 12;
const DOWN = 13;

function pad(index: number, pressed: number[] = [], id = 'Pad'): Gamepad {
  return {
    id,
    index,
    mapping: 'standard',
    connected: true,
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: pressed.includes(i),
      touched: pressed.includes(i),
      value: pressed.includes(i) ? 1 : 0,
    })),
    vibrationActuator: { playEffect: vi.fn(), reset: vi.fn() },
  };
}

describe('the pad reader', () => {
  it('announces a pad once, when it is first seen', () => {
    const connected = vi.fn();
    const read = createPadReader(connected);
    const only = pad(0);

    read([only]);
    read([only]);

    expect(connected.mock.calls).toEqual([[only]]);
  });

  it('merges the keys of every pad', () => {
    const read = createPadReader(vi.fn());
    read([pad(0), pad(1)]);

    expect([...read([pad(0, [UP]), pad(1, [DOWN])])]).toEqual(['Up', 'Down']);
  });

  it('calibrates again a pad that left and came back', () => {
    const connected = vi.fn();
    const read = createPadReader(connected);
    read([pad(0), pad(1)]);
    read([pad(1)]);

    const keys = read([pad(0, [UP]), pad(1, [DOWN])]);

    expect([...keys]).toEqual(['Down']);
    expect(connected).toHaveBeenCalledTimes(3);
  });

  it('calibrates again when another pad takes the same place', () => {
    const read = createPadReader(vi.fn());
    read([pad(0)]);

    expect([...read([pad(0, [UP], 'Other')])]).toEqual([]);
  });
});
