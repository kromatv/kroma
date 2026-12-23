import { type Direction, Directions } from '@kromatv/spatial-nav';
import type { TVKeyEvent } from 'react-native';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import type { PerfSampler } from '../perf/perf';
import type { FocusServices } from './focus-services';

type Remote = FocusServices['remote'];

// The d-pad keys, in the navigator's words and in the player's own. The player
// chrome drives a virtual focus of its own instead of the spatial navigator (see
// player/lib/virtual-focus), so on Android it needs these presses from this
// host too - the tvOS half reads them straight off `useTVEventHandler`.
const PAD: Record<string, { direction: Direction; key: RemoteKey }> = {
  ArrowUp: { direction: Directions.UP, key: 'Up' },
  ArrowDown: { direction: Directions.DOWN, key: 'Down' },
  ArrowLeft: { direction: Directions.LEFT, key: 'Left' },
  ArrowRight: { direction: Directions.RIGHT, key: 'Right' },
  Enter: { direction: Directions.ENTER, key: 'Enter' },
};

// A hardware keyboard's keystroke, for whoever is collecting text.
function isTyped({ key, altKey, ctrlKey, metaKey }: TVKeyEvent): boolean {
  const modified = altKey || ctrlKey || metaKey;
  return !modified && (key === 'Backspace' || key.length === 1);
}

function type(remote: Remote, event: TVKeyEvent): void {
  if (isTyped(event)) {
    for (const handle of remote.typists) {
      handle(event.key);
    }
  }
}

/** A key going down on the host: a step of the ring, or a letter typed. */
export function hostKeyDown(remote: Remote, event: TVKeyEvent, perf: PerfSampler | null): void {
  const pad = PAD[event.code];
  if (!pad) {
    type(remote, event);
    return;
  }
  // Auto-repeat from a held direction is how a TV scrolls a long rail; a held
  // OK is one press.
  if (pad.direction !== Directions.ENTER || !remote.okRepeats()) {
    remote.stepRing(pad.direction, 'host', perf);
  }
  // Fanned to the player chrome as well, the same way `useTVEventHandler` feeds
  // both the navigator bridge and the player on tvOS. Sent whatever `stepRing`
  // decided: the chrome keeps its own virtual focus and counts its own presses
  // (see player/hooks/use-player-keys), so suppressing this to match the ring
  // would leave the player deaf instead of steady.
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
