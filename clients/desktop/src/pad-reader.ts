import type { EmitKey } from './gamepad-keys';
import { activeKeys, freshPadState, type PadState, updateCalibration } from './gamepad-map';

/** Reads the keys the connected pads assert, frame after frame, holding each
 * pad's calibration by its index. A pad seen for the first time, or swapped for
 * another at the same index, starts uncalibrated and is handed to `onConnect`. */
export function createPadReader(
  onConnect: (pad: Gamepad) => void,
): (pads: readonly Gamepad[]) => Set<EmitKey> {
  const states = new Map<number, PadState>();

  const stateFor = (pad: Gamepad): PadState => {
    const known = states.get(pad.index);
    if (known?.id === pad.id) {
      return known;
    }
    const state = freshPadState(pad.id);
    states.set(pad.index, state);
    onConnect(pad);
    return state;
  };

  return (pads) => {
    const connected = new Set(pads.map(({ index }) => index));
    for (const gone of [...states.keys()].filter((index) => !connected.has(index))) {
      states.delete(gone);
    }
    return new Set(
      pads.flatMap((pad) => {
        const state = stateFor(pad);
        updateCalibration(pad, state);
        return [...activeKeys(pad, state)];
      }),
    );
  };
}
