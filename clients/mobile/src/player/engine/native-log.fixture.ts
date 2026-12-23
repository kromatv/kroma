import type { player } from './engine.fixture';

type NativePlayer = ReturnType<typeof player>;

const SET = [
  'muted',
  'currentTime',
  'audioTrack',
  'playbackRate',
  'staysActiveInBackground',
  'showNowPlayingNotification',
] as const;

const sourceOf = (source: unknown) =>
  source && typeof source === 'object' && 'uri' in source ? String(source.uri) : String(source);

const written = (value: unknown) =>
  value && typeof value === 'object' && 'id' in value ? String(value.id) : String(value);

/** What the engine does to the native player from here on, in order: `play`,
 * `pause`, `open <uri>`, and `<property>=<value>` for each property it sets. */
export function nativeLog(native: NativePlayer): string[] {
  const log: string[] = [];
  const { play, pause, replaceAsync } = native;
  play.mockImplementation(() => {
    log.push('play');
    native.playing = true;
  });
  pause.mockImplementation(() => {
    log.push('pause');
    native.playing = false;
  });
  replaceAsync.mockImplementation((source) => {
    log.push(`open ${sourceOf(source)}`);
    return Promise.resolve();
  });
  for (const name of SET) {
    let held: unknown = native[name];
    Object.defineProperty(native, name, {
      configurable: true,
      get: () => held,
      set: (value: unknown) => {
        log.push(`${name}=${written(value)}`);
        held = value;
      },
    });
  }
  return log;
}
