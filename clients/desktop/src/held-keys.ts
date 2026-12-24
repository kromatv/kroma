import { type EmitKey, REPEATABLE } from './gamepad-keys';

const REPEAT_DELAY_MS = 400;
const REPEAT_EVERY_MS = 120;

export interface KeyStroke {
  type: 'keydown' | 'keyup';
  key: EmitKey;
  repeat: boolean;
}

/** Remembers which keys are down. Told the keys asserted at each frame, it
 * answers the strokes a keyboard would send: one `keydown`, its repeats while a
 * repeatable key is held, and the `keyup` when it is let go. */
export function createHeldKeys(): (active: ReadonlySet<EmitKey>, at: number) => KeyStroke[] {
  const nextRepeat = new Map<EmitKey, number>();

  const strokesOf = (key: EmitKey, at: number): KeyStroke[] => {
    const due = nextRepeat.get(key);
    if (due === undefined) {
      nextRepeat.set(key, at + REPEAT_DELAY_MS);
      return [{ type: 'keydown', key, repeat: false }];
    }
    if (at < due || !REPEATABLE.has(key)) {
      return [];
    }
    nextRepeat.set(key, at + REPEAT_EVERY_MS);
    return [{ type: 'keydown', key, repeat: true }];
  };

  return (active, at) => {
    const downs = [...active].flatMap((key) => strokesOf(key, at));
    const released = [...nextRepeat.keys()].filter((key) => !active.has(key));
    for (const key of released) {
      nextRepeat.delete(key);
    }
    return [...downs, ...released.map((key) => ({ type: 'keyup' as const, key, repeat: false }))];
  };
}
