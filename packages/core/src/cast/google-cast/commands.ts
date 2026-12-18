import type { CastCommand } from '@kromatv/client/cast';
import type { ItemId } from '@kromatv/client/media';
import type { GoogleCastBridge, GoogleCastMediaStatus } from './bridge';
import type { Casting, GoogleCastFailure, Playhead } from './casting';
import type { GoogleCastChoice } from './plan';
import { renditionTrack } from './status';
import { castableSubtitles, textTrackId } from './tracks';

/** A reload of the title at `atMs` of it, with part of the choice changed,
 *  paused after it loads when `paused`. */
export interface GoogleCastReload {
  atMs: number;
  choice?: Partial<GoogleCastChoice>;
  paused: boolean;
}

type Outcome = Promise<GoogleCastFailure | null>;

/** What a cast order needs from the session it is sent to. */
export interface GoogleCastControl {
  bridge: GoogleCastBridge;
  casting: () => Casting | null;
  media: () => GoogleCastMediaStatus | null;
  position: () => number;
  playing: () => boolean;
  now: () => number;
  hold: (held: Omit<Playhead, 'at'>) => void;
  patch: (change: Partial<Casting>) => void;
  save: () => void;
  reload: (change: GoogleCastReload) => Outcome;
  start: (itemId: ItemId, positionMs: number) => Outcome;
  next: () => Outcome;
  stop: () => Outcome;
}

const REAP_SAFE_MS = 150_000;
const NOTHING_CAST: Outcome = Promise.resolve('cast.failed');

async function attempt(order: () => Promise<void>): Outcome {
  try {
    await order();
    return null;
  } catch {
    return 'cast.failed';
  }
}

function pause(control: GoogleCastControl): Outcome {
  if (!control.casting()) {
    return NOTHING_CAST;
  }
  control.hold({ positionMs: control.position(), playing: false });
  control.patch({ pausedAt: control.now() });
  control.save();
  return attempt(() => control.bridge.pause());
}

function reaped(casting: Casting, now: number): boolean {
  return (
    casting.stream.kind === 'remux' &&
    casting.pausedAt !== null &&
    now - casting.pausedAt > REAP_SAFE_MS
  );
}

function resume(control: GoogleCastControl): Outcome {
  const casting = control.casting();
  if (!casting) {
    return NOTHING_CAST;
  }
  if (reaped(casting, control.now())) {
    return control.reload({ atMs: control.position(), paused: false });
  }
  control.hold({ positionMs: control.position(), playing: true });
  control.patch({ pausedAt: null });
  return attempt(() => control.bridge.play());
}

function seek(control: GoogleCastControl, positionMs: number): Outcome {
  const casting = control.casting();
  if (!casting) {
    return NOTHING_CAST;
  }
  const end = casting.item.durationMs ?? Number.POSITIVE_INFINITY;
  const atMs = Math.min(Math.max(0, positionMs), end);
  if (casting.stream.kind === 'remux') {
    return control.reload({ atMs, paused: !control.playing() });
  }
  control.hold({ positionMs: atMs, playing: control.playing() });
  return attempt(() => control.bridge.seek(atMs / 1000 - casting.originSec));
}

function setAudio(control: GoogleCastControl, audioIndex: number): Outcome {
  const casting = control.casting();
  if (!casting) {
    return NOTHING_CAST;
  }
  if (casting.choice.audioIndex === audioIndex) {
    return Promise.resolve(null);
  }
  const paused = !control.playing();
  return control.reload({ atMs: control.position(), choice: { audioIndex }, paused });
}

function showRendition(
  control: GoogleCastControl,
  casting: Casting,
  index: number | null,
): Outcome {
  const choice = { ...casting.choice, subtitleIndex: index };
  const media = control.media();
  const track = index === null || !media ? null : renditionTrack(media);
  control.patch({ choice, textPending: index !== null && track === null });
  if (index !== null && track === null) {
    return Promise.resolve(null);
  }
  return attempt(() => control.bridge.setActiveTracks(track === null ? [] : [track]));
}

function showSideLoaded(
  control: GoogleCastControl,
  casting: Casting,
  index: number | null,
): Outcome {
  control.patch({ choice: { ...casting.choice, subtitleIndex: index } });
  return attempt(() => control.bridge.setActiveTracks(index === null ? [] : [textTrackId(index)]));
}

function castable(casting: Casting, index: number | null): boolean {
  return index === null || castableSubtitles(casting.item).some((s) => s.index === index);
}

function setSubtitle(control: GoogleCastControl, index: number | null): Outcome {
  const casting = control.casting();
  if (!(casting && castable(casting, index))) {
    return NOTHING_CAST;
  }
  if (casting.stream.kind === 'direct') {
    return showSideLoaded(control, casting, index);
  }
  if (index === null || index === casting.rendition) {
    return showRendition(control, casting, index);
  }
  const paused = !control.playing();
  return control.reload({ atMs: control.position(), choice: { subtitleIndex: index }, paused });
}

type CommandType = CastCommand['type'];
type CommandOf<K extends CommandType> = Extract<CastCommand, { type: K }>;
type CommandTable = {
  [K in CommandType]: (control: GoogleCastControl, command: CommandOf<K>) => Outcome;
};

const COMMANDS: CommandTable = {
  play: (control, command) => control.start(command.itemId, command.positionMs ?? 0),
  pause,
  resume,
  togglePlay: (control) => (control.playing() ? pause(control) : resume(control)),
  seek: (control, command) => seek(control, command.positionMs),
  skip: (control, command) => seek(control, control.position() + command.deltaMs),
  skipNext: (control) => control.next(),
  stop: (control) => control.stop(),
  setAudio: (control, command) => setAudio(control, command.index),
  setSubtitle: (control, command) => setSubtitle(control, command.index),
};

/** Carries out one cast order on a Google Cast TV. A seek on a remux, a new
 *  audio track and a subtitle the remux does not carry are reloads at the same
 *  spot, because the Default Media Receiver seeks an event playlist badly and
 *  switches no audio track. */
export function runGoogleCastCommand<K extends CommandType>(
  control: GoogleCastControl,
  command: CommandOf<K>,
): Outcome {
  const type: K = command.type;
  const handler: CommandTable[K] = COMMANDS[type];
  return handler(control, command);
}
