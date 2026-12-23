import type { ItemId } from '@kromatv/client/media';
import { type PlaybackPing, PlaybackSessionId } from '@kromatv/client/playback';
import { reportedState } from '@kromatv/core';

// The server drops a session 30 s after its last beat and logs it to history
// (SESSION_TTL in services/playback/registry.rs). A beat later than that is not a
// heartbeat: the registry has already closed and recorded the session, so pinging
// the same id opens a NEW one. A suspended app is where this bites.
const SESSION_TTL_MS = 30_000;

const END_OF_FILE_SEC = 5;

export interface HeartbeatSnapshot {
  positionSec: number;
  durationSec: number;
  playing: boolean;
  waiting: boolean;
  mode: 'direct' | 'master';
  aac: boolean;
  audioLang?: string;
  subtitleLang?: string;
}

/** Whether this playback ran the file out, within five seconds. A fact about
 *  this device, not the account's watched verdict: that one stays the server's,
 *  applied when the save lands. */
export function reachedEnd(s: HeartbeatSnapshot): boolean {
  return s.durationSec > 0 && s.positionSec >= s.durationSec - END_OF_FILE_SEC;
}

/** The playhead and the length the server stores, the length null while it is
 * unknown. */
export function savedPosition(s: HeartbeatSnapshot) {
  return {
    positionMs: Math.round(s.positionSec * 1000),
    durationMs: Math.round(s.durationSec * 1000) || null,
  };
}

/** One title watched on this device, whatever client it is reached through. */
export interface Viewing {
  itemId: ItemId;
  sequence: number;
  id: PlaybackSessionId;
  /** Whether the server knows this session, so a title that never played is
   *  neither registered nor stopped. */
  opened: boolean;
  terminated: boolean;
  lastBeat: { at: number; positionSec: number } | null;
  /** The last ping sent. A stop that overtakes its own ping ends nothing, and
   * the ping then leaves a session no one will ever close. */
  inFlight: Promise<unknown>;
}

interface Viewer {
  device: string;
  owner: string;
}

// Not a secret and never an auth token, so this needs uniqueness, not
// unpredictability. React Native has no `crypto.randomUUID`, and pulling in a
// native crypto module just to name a dashboard row isn't a trade worth making.
function newSessionId({ device, owner }: Viewer, sequence: number): PlaybackSessionId {
  const slug = device.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
  return PlaybackSessionId.parse(
    `mob-${slug}-${Date.now().toString(36)}-${owner.replace(/[^a-z0-9]/gi, '')}-${sequence.toString(36)}`,
  );
}

/** The viewing of a title: the one that runs when it is of the same title, for
 * a client swapped underneath a running player is no new viewing. */
export function viewingOf(itemId: ItemId, running: Viewing | null, viewer: Viewer): Viewing {
  if (running?.itemId === itemId) {
    return running;
  }
  const sequence = running ? running.sequence + 1 : 0;
  return {
    itemId,
    sequence,
    id: newSessionId(viewer, sequence),
    opened: false,
    terminated: false,
    lastBeat: null,
    inFlight: Promise.resolve(),
  };
}

function beatBeforeGap({ lastBeat }: Viewing, now: number): Viewing['lastBeat'] {
  return lastBeat && now - lastBeat.at > SESSION_TTL_MS ? lastBeat : null;
}

/** Records a beat, and answers whether the server is to hear it: always for a
 * session it knows, and for any other only once the title really plays. */
export function takeBeat(viewing: Viewing, s: HeartbeatSnapshot, now: number): boolean {
  const beforeGap = beatBeforeGap(viewing, now);
  viewing.lastBeat = { at: now, positionSec: s.positionSec };
  if (viewing.opened && !beforeGap) {
    return true;
  }
  // Re-opening across a gap takes a playhead that moved through it: the
  // transport flag survives a suspended app, the position does not.
  const moved = !beforeGap || s.positionSec > beforeGap.positionSec;
  viewing.opened = moved && reportedState(s) === 'playing';
  return viewing.opened;
}

function pingMode(s: HeartbeatSnapshot): 'direct' | 'remux' | 'transcode' {
  if (s.mode === 'direct') {
    return 'direct';
  }
  return s.aac ? 'transcode' : 'remux';
}

/** What the server is told of a viewing. */
export function pingOf(
  { id, itemId }: Viewing,
  s: HeartbeatSnapshot,
  device: string,
): PlaybackPing {
  return {
    sessionId: id,
    itemId,
    ...savedPosition(s),
    state: reportedState(s),
    mode: pingMode(s),
    player: 'Kroma Mobile',
    device,
    audio: s.audioLang,
    subtitle: s.subtitleLang,
  };
}
