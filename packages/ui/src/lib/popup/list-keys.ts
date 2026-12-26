import { armEscapeGuard } from '#ui/lib/keys/escape-guard';

/** The list a panel's keyboard walks: its rows, the active one, and what a key does. */
export interface ListKeysAt {
  count: number;
  active: number;
  setActive: (index: number) => void;
  disabledAt?: (index: number) => boolean;
  labelAt?: (index: number) => string | undefined;
  onPick: (index: number) => void;
  onClose: () => void;
}

/** Activates the first row that takes it from `from` on, `from` left out. */
export function moveActive(at: ListKeysAt, from: number, delta: -1 | 1): void {
  for (let index = from + delta; index >= 0 && index < at.count; index += delta) {
    if (!at.disabledAt?.(index)) {
      at.setActive(index);
      return;
    }
  }
}

function pickActive({ active, disabledAt, onPick }: ListKeysAt): void {
  if (!disabledAt?.(active)) {
    onPick(active);
  }
}

/** What each key that has a meaning of its own does to a list. */
export const LIST_KEYS = new Map<string, (at: ListKeysAt) => void>([
  ['ArrowDown', (at) => moveActive(at, at.active, 1)],
  ['ArrowUp', (at) => moveActive(at, at.active, -1)],
  ['Home', (at) => moveActive(at, -1, 1)],
  ['End', (at) => moveActive(at, at.count, -1)],
  ['Enter', pickActive],
  [' ', pickActive],
  [
    'Escape',
    ({ onClose }) => {
      armEscapeGuard();
      onClose();
    },
  ],
  ['Tab', ({ onClose }) => onClose()],
]);

const PAUSE_MS = 500;

/** What was typed so far to find a row, and when. */
export interface Typed {
  buffer: string;
  last: number;
}

/** What is typed once `key` is added; a pause before it starts a new word. */
export function typedWith({ buffer, last }: Typed, key: string): Typed {
  const now = Date.now();
  return { buffer: (now - last > PAUSE_MS ? '' : buffer) + key.toLowerCase(), last: now };
}

/** Activates the first row that takes it and whose label starts with `start`. */
export function findTyped({ count, disabledAt, labelAt, setActive }: ListKeysAt, start: string) {
  for (let index = 0; index < count; index += 1) {
    if (!disabledAt?.(index) && labelAt?.(index)?.toLowerCase().startsWith(start)) {
      setActive(index);
      return;
    }
  }
}
