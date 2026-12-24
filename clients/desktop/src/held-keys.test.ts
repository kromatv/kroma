import { describe, expect, it } from 'vitest';
import type { EmitKey } from './gamepad-keys';
import { createHeldKeys } from './held-keys';

const down = (...keys: EmitKey[]) => new Set(keys);

describe('held keys', () => {
  it('sends one keydown for a key that has just been pressed', () => {
    const strokes = createHeldKeys();

    expect(strokes(down('Up'), 0)).toEqual([{ type: 'keydown', key: 'Up', repeat: false }]);
    expect(strokes(down('Up'), 16)).toEqual([]);
  });

  it('repeats a held direction from the delay on, then at the repeat pace', () => {
    const strokes = createHeldKeys();
    strokes(down('Down'), 1_000);

    const sent = [1_399, 1_400, 1_519, 1_520].map((at) => strokes(down('Down'), at));

    const repeat = { type: 'keydown', key: 'Down', repeat: true };
    expect(sent).toEqual([[], [repeat], [], [repeat]]);
  });

  it.each<EmitKey>(['Enter', 'Back', 'PlayPause'])('never repeats a held %s', (key) => {
    const strokes = createHeldKeys();
    strokes(down(key), 0);

    expect(strokes(down(key), 5_000)).toEqual([]);
  });

  it('sends a keyup for each key let go, after what is newly pressed', () => {
    const strokes = createHeldKeys();
    strokes(down('Left', 'Enter'), 0);

    expect(strokes(down('Right'), 16)).toEqual([
      { type: 'keydown', key: 'Right', repeat: false },
      { type: 'keyup', key: 'Left', repeat: false },
      { type: 'keyup', key: 'Enter', repeat: false },
    ]);
  });

  it('takes a key pressed again as a new press', () => {
    const strokes = createHeldKeys();
    strokes(down('Up'), 0);
    strokes(down(), 16);

    expect(strokes(down('Up'), 32)).toEqual([{ type: 'keydown', key: 'Up', repeat: false }]);
  });
});
