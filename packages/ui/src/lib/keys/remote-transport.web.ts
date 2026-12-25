import { type Direction, Directions } from '@kromatv/spatial-nav';
import { holdsCaret, webDocument } from '../dom/dom';
import { walkTab } from '../focus/focus-tab';
import type { RemoteTransportOptions } from './remote-transport-types';

/** The navigator's direction for each `KeyboardEvent.key` a remote sends. Tizen and
 *  webOS name the four directions without the `Arrow` prefix. */
export const KEYS: Record<string, Direction> = {
  ArrowUp: Directions.UP,
  ArrowDown: Directions.DOWN,
  ArrowLeft: Directions.LEFT,
  ArrowRight: Directions.RIGHT,
  Enter: Directions.ENTER,
  Up: Directions.UP,
  Down: Directions.DOWN,
  Left: Directions.LEFT,
  Right: Directions.RIGHT,
};

// `KeyboardEvent.key` is Chrome 51 and the oldest tier is 47: without `keyCode` the app draws on a
// 2017 set and cannot be navigated. `code` is Chrome 48, and `which` is deprecated too.
type LegacyKeyboardEvent = { keyCode: number };
export const legacyCode = (event: KeyboardEvent): number => (event as LegacyKeyboardEvent).keyCode;

/** {@link KEYS} by legacy `keyCode`, for an engine that reports no `key`. */
export const CODES: Record<number, Direction> = {
  37: Directions.LEFT,
  38: Directions.UP,
  39: Directions.RIGHT,
  40: Directions.DOWN,
  13: Directions.ENTER,
};
export const TAB_CODE = 9;

// A click leaves the DOM focus on what was clicked, and the CSS focus rules draw a second ring
// there. A field keeps it, and so does the control the navigator gave it to (see `focus-mirror`).
function dropStrayFocus(document: Document, isMirrored: (element: unknown) => boolean): void {
  const held = document.activeElement as (HTMLElement & { blur?: () => void }) | null;
  if (!held || held === document.body || holdsCaret(held) || isMirrored(held)) {
    return;
  }
  held.blur?.();
}

// Only where `key` is absent: a button that reports `Unidentified` with an old keyCode must not
// steer the navigator.
const directionOf = (event: KeyboardEvent): Direction | undefined =>
  event.key ? KEYS[event.key] : CODES[legacyCode(event)];

const isTab = (event: KeyboardEvent) =>
  event.key === 'Tab' || (!event.key && legacyCode(event) === TAB_CODE);

type Handle = (direction: Direction) => void;

function listen(
  document: Document,
  handle: Handle,
  { probe, mirror }: Pick<RemoteTransportOptions, 'probe' | 'mirror'>,
): () => void {
  // No guard for text entry: react-native-web's TextInput stops every keydown, so a key pressed in
  // a field never gets here. Without preventDefault an arrow scrolls a television's page.
  const steer = (event: KeyboardEvent) => {
    const direction = directionOf(event);
    if (!direction) {
      return;
    }
    event.preventDefault();
    if (direction === Directions.ENTER && event.repeat) {
      return;
    }
    dropStrayFocus(document, mirror.isMirrored);
    handle(direction);
  };
  // Tab would move the DOM focus, a second focus beside the navigator's, so it drives the
  // navigator in reading order (see `focus-tab`).
  const onKey = (event: KeyboardEvent) => {
    if (!isTab(event)) {
      steer(event);
      return;
    }
    event.preventDefault();
    dropStrayFocus(document, mirror.isMirrored);
    walkTab(handle, probe, event.shiftKey);
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (directionOf(event) === Directions.ENTER) {
      handle(Directions.RELEASE);
    }
  };
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);
  return () => {
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('keyup', onKeyUp);
  };
}

export function createRemoteTransport({ enabled, probe, mirror }: RemoteTransportOptions) {
  const handlers = new Set<Handle>();
  return {
    subscribe(handle: Handle) {
      if (!enabled) {
        return () => {};
      }
      handlers.add(handle);
      const document = webDocument();
      const unlisten = document && listen(document, handle, { probe, mirror });
      return () => {
        handlers.delete(handle);
        unlisten?.();
      };
    },
    postRemoteDirection(direction: Direction) {
      for (const handle of handlers) {
        handle(direction);
      }
    },
    enabled,
  };
}
