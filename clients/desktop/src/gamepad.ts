import { KEY_NAME } from './gamepad-keys';
import { createHeldKeys, type KeyStroke } from './held-keys';
import { createPadReader } from './pad-reader';

// Gamepad -> TV navigation bridge. The 10-foot input model is keyboard-shaped
// (@kromatv/tv resolves `keydown`/`keyup` on `window`), so this polls the Gamepad
// API and dispatches the matching synthetic key events.
//
// Debug: `localStorage.setItem('kroma.gamepadDebug', '1')` then reload.

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

const isDebugging = (): boolean =>
  typeof localStorage !== 'undefined' && localStorage.getItem('kroma.gamepadDebug') === '1';

const rawSnapshot = (pad: Gamepad): string => {
  const btns = pad.buttons.flatMap((b, i) => (b.pressed || b.value > 0.05 ? [i] : []));
  const axes = pad.axes.map((v) => v.toFixed(2)).join(',');
  return `[gamepad] raw pad${pad.index} buttons=[${btns.join(',')}] axes=[${axes}]`;
};

function logFrame(pads: readonly Gamepad[], strokes: readonly KeyStroke[]): void {
  const changes = strokes.filter(({ repeat }) => !repeat);
  const raw = changes.some(({ type }) => type === 'keydown') ? pads.map(rawSnapshot) : [];
  for (const line of [
    ...raw,
    ...changes.map(({ type, key }) => `[gamepad] ${type} ${KEY_NAME[key]}`),
  ]) {
    console.debug(line);
  }
}

function logConnected(pad: Gamepad): void {
  console.info(
    `[gamepad] connected "${pad.id}" mapping=${pad.mapping || 'none'} ` +
      `${pad.buttons.length} buttons ${pad.axes.length} axes`,
  );
}

const dispatch = ({ type, key, repeat }: KeyStroke): boolean =>
  window.dispatchEvent(
    new KeyboardEvent(type, { key: KEY_NAME[key], bubbles: true, cancelable: true, repeat }),
  );

/** Starts translating connected gamepads into TV key events, and returns the
 * stopper. A no-op where the Gamepad API is absent. */
export function startGamepadBridge(): () => void {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return () => {};
  }
  const log = isDebugging() ? logFrame : () => {};
  const readPads = createPadReader(logConnected);
  const strokesOf = createHeldKeys();
  let raf = 0;
  let stopped = false;

  const tick = () => {
    if (stopped) {
      return;
    }
    const pads = [...navigator.getGamepads()].filter((pad) => pad != null);
    const strokes = strokesOf(readPads(pads), now());
    log(pads, strokes);
    strokes.forEach(dispatch);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
