import type { EmitKey } from './gamepad-keys';

// Real pads leave the W3C layout, above all under WebKitGTK: the D-pad becomes a pair of hat axes
// (6/7), an analog trigger an axis at rest on -1, and the buttons past the four faces shift. So an
// input counts once seen at rest, and a trigger needs a real pull.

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

// Only the indices that hold in evdev and SDL alike. Not 6/7/8: Select, Start, Guide or a trigger,
// depending on the backend.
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

// A real pull only: some backends flip `pressed` at a feather touch.
const STANDARD_TRIGGERS: ReadonlySet<number> = new Set([6, 7]);

const STICK_DEADZONE = 0.5;
const TRIGGER_PULL = 0.5;
const NEUTRAL_AXIS = 0.15;
const NEUTRAL_BUTTON = 0.1;

export interface PadState {
  id: string;
  axisReady: boolean[];
  buttonReady: boolean[];
  hat9Ready: boolean;
}

export function freshPadState(id: string): PadState {
  return { id, axisReady: [], buttonReady: [], hat9Ready: false };
}

const inDeadzone = (axis: number): boolean => Math.abs(axis) <= STICK_DEADZONE;

// One direction: a diagonal push must not press two keys.
function dominantDirection(x: number, y: number): EmitKey[] {
  if (inDeadzone(x) && inDeadzone(y)) {
    return [];
  }
  if (Math.abs(x) > Math.abs(y)) {
    return [x < 0 ? 'Left' : 'Right'];
  }
  return [y < 0 ? 'Up' : 'Down'];
}

// One axis for the whole hat, on raw layouts: 8 places from -1 (up) clockwise in steps of 2/7, at
// rest out of range (about 1.29), so a stick at 1.0 is never taken for it.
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

// Raw layouts give the D-pad as axes 6/7. A standard pad has exactly 4 axes.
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
