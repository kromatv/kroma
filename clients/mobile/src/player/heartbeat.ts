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

/** How the stream is made, in the server's words. */
export function pingMode(s: HeartbeatSnapshot): 'direct' | 'remux' | 'transcode' {
  if (s.mode === 'direct') {
    return 'direct';
  }
  return s.aac ? 'transcode' : 'remux';
}
