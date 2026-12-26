import type { GoogleCastMediaStatus, GoogleCastSnapshot } from './bridge';
import type { Casting, Playhead } from './casting';

/** What a snapshot says about the title this sender loaded: the session is
 *  gone, the TV plays something else, the title ended (and why), the TV
 *  reported where it is, or nothing yet. */
export type GoogleCastHeard =
  | { kind: 'gone' }
  | { kind: 'elsewhere' }
  | { kind: 'ended'; reason: 'finished' | 'cancelled' | 'error' }
  | { kind: 'report'; media: GoogleCastMediaStatus }
  | { kind: 'quiet' };

function idle(media: GoogleCastMediaStatus): GoogleCastHeard {
  const reason = media.idleReason;
  if (reason === 'finished' || reason === 'cancelled' || reason === 'error') {
    return { kind: 'ended', reason };
  }
  return { kind: 'quiet' };
}

/** Reads `snapshot` for the title `itemId`. An idle player that names no
 *  reason, or one interrupted by a newer LOAD, says nothing. */
export function hear(snapshot: GoogleCastSnapshot, itemId: string): GoogleCastHeard {
  if (!snapshot.connected) {
    return { kind: 'gone' };
  }
  const media = snapshot.media;
  if (!media) {
    return { kind: 'quiet' };
  }
  if (media.itemId !== itemId) {
    return media.state === 'idle' ? { kind: 'quiet' } : { kind: 'elsewhere' };
  }
  return media.state === 'idle' ? idle(media) : { kind: 'report', media };
}

/** Whether the TV still has to show the next picture of what it was sent. It
 *  answers a LOAD idle, and stays so until the film starts to come in. */
export function isOnItsWay({ state }: GoogleCastMediaStatus): boolean {
  return state === 'idle' || state === 'buffering';
}

/** The playhead a report gives, in ms of the title: the TV counts from the
 *  start of what it loaded, which on a remux is `originSec` into the title. The
 *  note on the TV has the last word on it, since another remote of the same
 *  phone may have loaded the title again. */
export function reportedPlayhead(
  casting: Casting,
  media: GoogleCastMediaStatus,
  now: number,
): Playhead {
  const { originSec } = media.note ?? casting;
  return {
    positionMs: Math.round((originSec + media.positionSec) * 1000),
    playing: media.state === 'playing',
    at: now,
  };
}

/** The text track a remux master's subtitle rendition became on the TV. */
export function renditionTrack(media: GoogleCastMediaStatus): number | null {
  return media.tracks.find((track) => track.kind === 'text')?.id ?? null;
}

/** A report heard: the casting and playhead after it, where to save the
 *  resume point (the TV stopped moving), and the rendition text track to
 *  switch on now that the TV lists it. */
export interface Reported {
  casting: Casting;
  playhead: Playhead;
  saveAt: number | null;
  showTrack: number | null;
}

/** A report on the title being cast, `was` the playhead before it. */
export interface Report {
  casting: Casting;
  was: Playhead | null;
  media: GoogleCastMediaStatus;
  now: number;
}

function momentsOf({
  casting,
  media,
  now,
}: Report): Pick<Casting, 'originSec' | 'pausedAt' | 'playedAt'> {
  return {
    originSec: (media.note ?? casting).originSec,
    pausedAt: media.state === 'paused' ? (casting.pausedAt ?? now) : null,
    playedAt: casting.playedAt ?? (media.state === 'playing' ? now : null),
  };
}

/** What a report changes about the title being cast. */
export function afterReport(report: Report): Reported {
  const { casting, was, media, now } = report;
  const playhead = reportedPlayhead(casting, media, now);
  const showTrack = casting.textPending ? renditionTrack(media) : null;
  const textPending = casting.textPending && showTrack === null;
  return {
    casting: { ...casting, ...momentsOf(report), textPending },
    playhead,
    saveAt: was?.playing && !playhead.playing ? playhead.positionMs : null,
    showTrack,
  };
}
