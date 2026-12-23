import type { PlayerNavActions } from '#ui/components/organisms/player/hooks/use-player-nav.hook';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';

type Answer = (actions: PlayerNavActions) => void;

const togglePlay: Answer = (a) => a.togglePlay();
const back: Answer = (a) => a.seekNudge(-1, 'hold');

const ANSWERS: ReadonlyMap<RemoteKey, Answer> = new Map([
  ['Play', togglePlay],
  ['Pause', togglePlay],
  ['PlayPause', togglePlay],
  ['Next', (a) => a.onNext()],
  ['Prev', back],
  ['Rewind', back],
  ['FastForward', (a) => a.seekNudge(1, 'hold')],
  ['Stop', (a) => a.onExit('stop')],
]);

/** The keys {@link handleMediaKey} answers: a transport press drives the film
 *  itself, so it acts wherever the player is rather than waiting for the chrome. */
const TRANSPORT_KEYS: ReadonlySet<RemoteKey> = new Set(ANSWERS.keys());

/** The transport keys that change what the player shows, and so bring a hidden
 *  chrome back. The others only drive the film: the picture itself (and the stage
 *  pill, for a seek) says what they did, so a hidden chrome stays hidden. */
const LOUD_KEYS: ReadonlySet<RemoteKey> = new Set(['Next', 'Stop']);

/** The quiet keys that flip play and pause. */
const PLAY_KEYS: ReadonlySet<RemoteKey> = new Set(['Play', 'Pause', 'PlayPause']);

function handleMediaKey(key: RemoteKey, actions: PlayerNavActions): boolean {
  const answer = ANSWERS.get(key);
  answer?.(actions);
  return answer !== undefined;
}

export { handleMediaKey, LOUD_KEYS, PLAY_KEYS, TRANSPORT_KEYS };
