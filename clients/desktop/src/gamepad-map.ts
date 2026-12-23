import type { EmitKey } from './gamepad-keys';

// Pure gamepad decoding for the desktop bridge (see gamepad.ts for the loop).
//
// Real pads are messier than the W3C `standard` layout, especially under WebKitGTK
// (the Deck's Tauri webview), which can expose the raw evdev layout instead:
//  - the D-pad becomes a hat AXIS pair (typically axes 6/7), not buttons 12-15
//  - analog triggers become axes resting at -1, or buttons whose `pressed` flips
//    on a feather touch
//  - button indices past the face buttons shift (6/7 may be Select/Start, not L2/R2)
// So: buttons/axes are only honored once seen at rest (kills anything stuck at -1),
// triggers need a real >= 0.5 pull, non-standard pads get a conservative button
// table plus hat-axis D-pad decoding.

// Standard W3C layout, used when the pad declares `mapping === 'standard'`.
const STANDARD_BUTTONS: Readonly<Record<number, EmitKey>> = {
  0: 'Enter', // A  (South) - select / OK
  1: 'Back', // B  (East)  - back
  2: 'PlayPause', // X  (West)  - play/pause
  4: 'Rewind', // L1 - seek back
  5: 'FastForward', // R1 - seek forward
  6: 'Rewind', // L2
  7: 'FastForward', // R2
  8: 'Back', // View / Select
  12: 'Up', // D-pad up
  13: 'Down', // D-pad down
  14: 'Left', // D-pad left
  15: 'Right', // D-pad right
};

// Unknown layout: only the indices that hold across the common evdev/SDL orders
// (face buttons + bumpers). 6/7/8 are deliberately NOT mapped - depending on the
// backend they are Select/Start/Guide or analog triggers, and firing seek keys on
// those is exactly the "trigger does random things" failure. 12-15 kept as a
// harmless bonus for layouts that do put the D-pad there.
const FALLBACK_BUTTONS: Readonly<Record<number, EmitKey>> = {
  0: 'Enter',
  1: 'Back',
  2: 'PlayPause',
  4: 'Rewind',
  5: 'FastForward',
  12: 'Up',
  13: 'Down',
  14: 'Left',
  15: 'Right',
};

// Analog triggers in the standard layout: honored only on a real pull, never on
// `pressed` alone (some backends flip `pressed` at a feather touch).
const STANDARD_TRIGGERS: ReadonlySet<number> = new Set([6, 7]);

const STICK_DEADZONE = 0.5; // stick/hat push past this counts as a direction
const TRIGGER_PULL = 0.5; // analog trigger value that counts as pressed
const NEUTRAL_AXIS = 0.15; // |axis| below this counts as "seen at rest"
const NEUTRAL_BUTTON = 0.1; // button value below this counts as "seen at rest"

// Per-pad calibration: an input is only trusted after it has been observed at
// rest once. A trigger axis resting at -1 (raw evdev) or a miscalibrated button
// never qualifies, so it can never emit phantom keys.
export interface PadState {
  id: string;
  axisReady: boolean[];
  buttonReady: boolean[];
  hat9Ready: boolean; // axis 9 seen at its out-of-range rest value (classic hat)
}

export function freshPadState(id: string): PadState {
  return { id, axisReady: [], buttonReady: [], hat9Ready: false };
}

const inDeadzone = (axis: number): boolean => Math.abs(axis) <= STICK_DEADZONE;

// One dominant direction: a diagonal push must not fire two keys.
function dominantDirection(x: number, y: number): EmitKey[] {
  if (inDeadzone(x) && inDeadzone(y)) {
    return [];
  }
  if (Math.abs(x) > Math.abs(y)) {
    return [x < 0 ? 'Left' : 'Right'];
  }
  return [y < 0 ? 'Up' : 'Down'];
}

// Classic single-axis hat encoding (axis 9 on 10-axis raw layouts): 8 positions
// from -1 (up) clockwise in steps of 2/7, resting OUT of range (~1.29). Only
// decoded once that rest value has been seen, so a stick maxing at exactly 1.0
// can never be mistaken for it.
const HAT9_DIRS: ReadonlyArray<ReadonlyArray<EmitKey>> = [
  ['Up'],
  ['Up', 'Right'],
  ['Right'],
  ['Down', 'Right'],
  ['Down'],
  ['Down', 'Left'],
  ['Left'],
  ['Up', 'Left'],
];

const HAT9_MAX = 1.001;
const HAT9_TOLERANCE = 0.05;

function decodeHat9(v: number): readonly EmitKey[] {
  const step = Math.round(((v + 1) * 7) / 2);
  const notch = (step * 2) / 7 - 1;
  const atRest = Math.abs(v) > HAT9_MAX;
  const offNotch = Math.abs(v - notch) > HAT9_TOLERANCE;
  return atRest || offNotch ? [] : (HAT9_DIRS[step] ?? []);
}

export function updateCalibration(pad: Gamepad, state: PadState): void {
  pad.axes.forEach((v, i) => {
    if (Math.abs(v) < NEUTRAL_AXIS) {
      state.axisReady[i] = true;
    }
  });
  pad.buttons.forEach((b, i) => {
    if (!b.pressed && b.value < NEUTRAL_BUTTON) {
      state.buttonReady[i] = true;
    }
  });
  if (Math.abs(pad.axes[9] ?? 0) > HAT9_MAX) {
    state.hat9Ready = true;
  }
}

function pressedButtons(pad: Gamepad, state: PadState): EmitKey[] {
  const standard = pad.mapping === 'standard';
  const table = standard ? STANDARD_BUTTONS : FALLBACK_BUTTONS;
  const isTrigger = (i: number) => standard && STANDARD_TRIGGERS.has(i);
  return pad.buttons.flatMap((button, i) => {
    const pressed = button.value >= TRIGGER_PULL || (button.pressed && !isTrigger(i));
    return pressed && state.buttonReady[i] ? (table[i] ?? []) : [];
  });
}

const trustedAxis = (pad: Gamepad, state: PadState, i: number): number =>
  state.axisReady[i] ? (pad.axes[i] ?? 0) : 0;

// Raw layouts expose the D-pad as a hat axis pair (6/7 after sticks+triggers).
// A true standard pad has exactly 4 axes, so length gates this, not `mapping`.
function hatDirections(pad: Gamepad, state: PadState): EmitKey[] {
  const pair =
    pad.axes.length >= 8
      ? dominantDirection(trustedAxis(pad, state, 6), trustedAxis(pad, state, 7))
      : [];
  const single = pad.axes.length >= 10 && state.hat9Ready ? decodeHat9(pad.axes[9] ?? 0) : [];
  return [...pair, ...single];
}

/** The keys a pad is asserting this frame (buttons + left stick + hat D-pad). */
export function activeKeys(pad: Gamepad, state: PadState): Set<EmitKey> {
  return new Set([
    ...pressedButtons(pad, state),
    ...dominantDirection(trustedAxis(pad, state, 0), trustedAxis(pad, state, 1)),
    ...hatDirections(pad, state),
  ]);
}
