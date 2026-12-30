import { type Direction, Directions } from '@kromatv/spatial-nav';
import type { TVKeyEvent } from 'react-native';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import type { PerfSampler } from '../perf/perf';
import type { FocusServices } from './focus-services';

type Remote = FocusServices['remote'];

// In the navigator's words and in the player's own: the player has a virtual focus of its own
// (player/lib/virtual-focus) and needs these presses on Android.
const PAD: Record<string, { direction: Direction; key: RemoteKey }> = {
  ArrowUp: { direction: Directions.UP, key: 'Up' },
  ArrowDown: { direction: Directions.DOWN, key: 'Down' },
  ArrowLeft: { direction: Directions.LEFT, key: 'Left' },
  ArrowRight: { direction: Directions.RIGHT, key: 'Right' },
  Enter: { direction: Directions.ENTER, key: 'Enter' },
};

function isTyped({ key, altKey, ctrlKey, metaKey }: TVKeyEvent): boolean {
  const modified = altKey || ctrlKey || metaKey;
  return !modified && (key === 'Backspace' || key.length === 1);
}

/** Gives what a keyboard typed to whoever is collecting text. */
export function typeKey(remote: Remote, key: string): void {
  for (const handle of remote.typists) {
    handle(key);
  }
}

/** A key going down on the host: a step of the ring, or a letter typed. */
export function hostKeyDown(remote: Remote, event: TVKeyEvent, perf: PerfSampler | null): void {
  const pad = PAD[event.code];
  if (!pad) {
    if (isTyped(event)) {
      typeKey(remote, event.key);
    }
    return;
  }
  // A held direction repeats, which scrolls a long rail; a held OK is one press.
  if (pad.direction !== Directions.ENTER || !remote.okRepeats()) {
    remote.stepRing(pad.direction, 'host', perf);
  }
  // Sent whatever `stepRing` decided: the player counts its own presses
  // (player/hooks/use-player-keys), and holding these back would leave it deaf.
  for (const sub of remote.remoteKeys) {
    sub(pad.key);
  }
}

/** A key coming up on the host: only OK's says anything. */
export function hostKeyUp(remote: Remote, { code }: TVKeyEvent, perf: PerfSampler | null): void {
  if (PAD[code]?.direction !== Directions.ENTER) {
    return;
  }
  remote.okReleased();
  remote.stepRing(Directions.RELEASE, 'host', perf);
}
