import type { RemoteKey } from '@kromatv/ui/remote-keys';

// Only the logical keys we emit. Each value is the `KeyboardEvent.key` string that
// `resolveRemoteKey`'s KEY_NAMES table recognizes; that lookup wins, so we don't
// need the legacy `keyCode` (which browsers ignore in the KeyboardEvent ctor anyway).
export type EmitKey = Extract<
  RemoteKey,
  'Up' | 'Down' | 'Left' | 'Right' | 'Enter' | 'Back' | 'PlayPause' | 'Rewind' | 'FastForward'
>;

export const KEY_NAME: Record<EmitKey, string> = {
  Up: 'ArrowUp',
  Down: 'ArrowDown',
  Left: 'ArrowLeft',
  Right: 'ArrowRight',
  Enter: 'Enter',
  Back: 'Escape',
  PlayPause: 'MediaPlayPause',
  Rewind: 'MediaRewind',
  FastForward: 'MediaFastForward',
};

// Directions and seek auto-repeat while held (continuous scroll / accelerating
// seek, like a held remote arrow). Discrete actions must NOT repeat: nav already
// swallows a held Enter, but a repeated Back would pop several screens at once.
export const REPEATABLE: ReadonlySet<EmitKey> = new Set([
  'Up',
  'Down',
  'Left',
  'Right',
  'Rewind',
  'FastForward',
]);
