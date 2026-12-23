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

// `KeyboardEvent.key` is Chrome 51 and the deep tier's floor is 47, so on a 2017
// set the property is simply absent and every lookup above misses. The app then
// installs, paints correctly and cannot be navigated at all, which is the worst
// shape a failure can take: nothing looks wrong. Samsung's own simulator posts
// the same event, a keyCode and no `key`, which is how this was caught.
// Read once, here, because there is no undeprecated way to identify a key on an
// engine that predates `KeyboardEvent.key`: `code` is Chrome 48 and `which` is
// deprecated too. The tier this exists for is M47.
// `KeyboardEvent.keyCode` is deprecated in the DOM lib, but it is the only
// key identifier this engine tier exposes (see above). Reading it through a
// local shape keeps the one unavoidable access off the deprecated declaration.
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

// ONE focus, and it is the navigator's. A click parks DOM focus on whatever was
// clicked (react-native-web makes every pressable tabbable), and the CSS focus
// rules then draw a ring there while the navigator's ring is somewhere else -
// two rings, one of which nothing on a remote can move. The moment a key
// arrives, the navigator takes the focus back. A field is left alone: a caret
// belongs where the typing goes. So is the control the navigator itself handed
// the focus to (see `focus-mirror`), which is not stray at all.
function dropStrayFocus(document: Document, isMirrored: (element: unknown) => boolean): void {
  const held = document.activeElement as (HTMLElement & { blur?: () => void }) | null;
  if (!held || held === document.body || holdsCaret(held) || isMirrored(held)) {
    return;
  }
  held.blur?.();
}

// Only where `key` is absent. This file is shared with the web client and the
// modern tiers, where a button reporting `Unidentified` alongside a legacy
// keyCode would otherwise steer the navigator instead of being ignored.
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
  // No text-entry guard, deliberately: react-native-web's TextInput calls
  // stopPropagation() on every keydown (its issue #612), so a key pressed
  // while a field holds the caret never reaches this listener.
  // Without preventDefault a television's browser scrolls the page on an
  // arrow key and the focused control walks out of the viewport.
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
  // Tab is the browser's OWN focus walk, and it moves DOM focus - a second
  // focus, landing on a different control from the navigator's. Two owners
  // means two rings and a remote that resumes from somewhere the eye is not.
  // So Tab drives the navigator and never the browser - as reading order, which
  // is Tab's own meaning and not the right arrow's (see `focus-tab`).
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
