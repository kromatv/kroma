import type { CastCommand } from '@kromatv/client/cast';
import type { ItemId } from '@kromatv/client/media';
import { attempt } from './attempt';
import type { GoogleCastBridge, GoogleCastMediaStatus } from './bridge';
import type { Casting, GoogleCastFailure, Playhead } from './casting';
import type { GoogleCastChoice } from './plan';
import { renditionTrack } from './status';
import { castableSubtitles } from './tracks';

/** A reload of the title at `atMs` of it, with part of the choice changed. It
 *  plays on or waits there as it did before, unless `paused` says. */
export interface GoogleCastReload {
  atMs: number;
  choice?: Partial<GoogleCastChoice>;
  paused?: boolean;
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
  patch: (casting: Casting, change: Partial<Casting>) => void;
  save: () => void;
  reload: (casting: Casting, change: GoogleCastReload) => Outcome;
  start: (itemId: ItemId, positionMs: number) => Outcome;
  next: () => Outcome;
  stop: () => Outcome;
}

const REAP_SAFE_MS = 150_000;
const NOTHING_CAST: Outcome = Promise.resolve('cast.failed');

function pause(control: GoogleCastControl): Outcome {
  const casting = control.casting();
  if (!casting) {
    return NOTHING_CAST;
  }
  control.hold({ positionMs: control.position(), playing: false });
  control.patch(casting, { pausedAt: control.now() });
  control.save();
  return attempt(() => control.bridge.pause());
}

function reaped(casting: Casting, now: number): boolean {
  return casting.pausedAt !== null && now - casting.pausedAt > REAP_SAFE_MS;
}

function resume(control: GoogleCastControl): Outcome {
  const casting = control.casting();
  if (!casting) {
    return NOTHING_CAST;
  }
  if (reaped(casting, control.now())) {
    return control.reload(casting, { atMs: control.position(), paused: false });
  }
  control.hold({ positionMs: control.position(), playing: true });
  control.patch(casting, { pausedAt: null });
  return attempt(() => control.bridge.play());
}

function seek(control: GoogleCastControl, positionMs: number): Outcome {
  const casting = control.casting();
  if (!casting) {
    return NOTHING_CAST;
  }
  const end = casting.item.durationMs ?? Number.POSITIVE_INFINITY;
  return control.reload(casting, { atMs: Math.min(Math.max(0, positionMs), end) });
}

function setAudio(control: GoogleCastControl, audioIndex: number): Outcome {
  const casting = control.casting();
  if (!casting) {
    return NOTHING_CAST;
  }
  if (casting.choice.audioIndex === audioIndex) {
    return Promise.resolve(null);
  }
  return control.reload(casting, { atMs: control.position(), choice: { audioIndex } });
}

function showRendition(
  control: GoogleCastControl,
  casting: Casting,
  index: number | null,
): Outcome {
  const choice = { ...casting.choice, subtitleIndex: index };
  const media = control.media();
  const track = index === null || !media ? null : renditionTrack(media);
  const textPending = index !== null && track === null;
  control.patch(casting, { choice, textPending });
  if (textPending) {
    return Promise.resolve(null);
  }
  return attempt(() => control.bridge.setActiveTracks(track === null ? [] : [track]));
}

function castable(casting: Casting, index: number | null): boolean {
  return index === null || castableSubtitles(casting.item).some((s) => s.index === index);
}

function setSubtitle(control: GoogleCastControl, index: number | null): Outcome {
  const casting = control.casting();
  if (!(casting && castable(casting, index))) {
    return NOTHING_CAST;
  }
  if (index === null || index === casting.rendition) {
    return showRendition(control, casting, index);
  }
  return control.reload(casting, { atMs: control.position(), choice: { subtitleIndex: index } });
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

/** Carries out one cast order on a Google Cast TV. A seek, a new audio track
 *  and a subtitle the stream does not carry are reloads, because the Default
 *  Media Receiver seeks an event playlist badly and switches no audio track. */
export function runGoogleCastCommand<K extends CommandType>(
  control: GoogleCastControl,
  command: CommandOf<K>,
): Outcome {
  const type: K = command.type;
  const handler: CommandTable[K] = COMMANDS[type];
  return handler(control, command);
}
