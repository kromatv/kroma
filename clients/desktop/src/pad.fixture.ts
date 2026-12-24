import { vi } from 'vitest';

/** The gamepad `id` in slot `index`, with the buttons `pressed` held down. */
export function pad(index: number, pressed: number[] = [], id = 'Pad'): Gamepad {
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
