import type { RemoteKey } from '@kromatv/ui/remote-keys';

// Each value is a `KeyboardEvent.key` that `resolveRemoteKey` reads: browsers ignore `keyCode` in
// the event's constructor.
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

// Only what may repeat while held: a repeated Back would close several screens at once.
export const REPEATABLE: ReadonlySet<EmitKey> = new Set([
  'Up',
  'Down',
  'Left',
  'Right',
  'Rewind',
  'FastForward',
]);
