import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import type { MessageKey, TVars } from '@kromatv/i18n';
import { capabilities, type PlaybackCapabilities } from './capabilities';
import { canDirectPlay, UNNAMED_CODEC } from './directplay';

/** Browsers cannot decode AC3/EAC3/DTS/TrueHD, which plays as video with no
 * sound; `messageKey` is null when audio plays fine. */
export interface AudioSupport {
  canPlay: boolean;
  messageKey: MessageKey | null;
  messageVars?: TVars;
}

export function audioSupport(
  item: MediaItem,
  caps: PlaybackCapabilities = capabilities(),
): AudioSupport {
  const codec = item.audio?.codec;
  if (!codec) {
    return { canPlay: true, messageKey: null };
  }
  if (canDecodeAudioCodec(codec, caps)) {
    return { canPlay: true, messageKey: null };
  }
  return {
    canPlay: false,
    messageKey: 'player.audioUnsupported',
    messageVars: { codec: codec.toUpperCase() },
  };
}

/** Audio codecs ffmpeg can stream-copy into the fMP4 HLS variant, preserving
 * surround; others (DTS/TrueHD/FLAC/Opus) fall back to a stereo-AAC transcode. */
export const FMP4_COPY_CODECS = new Set<string>(['aac', 'ac3', 'eac3']);

/** Falls back to a single track for older payloads that only carry the
 * representative `audio`. */
export function audioTracksOf(item: MediaItem): AudioTrack[] {
  if (item.audioTracks?.length) {
    return item.audioTracks;
  }
  return item.audio ? [{ ...item.audio, index: item.audio.index ?? 0 }] : [];
}

/** A codec the table does not list is assumed decodable; one the probe could not
 *  name is not, because there is nothing to assume about. */
export function canDecodeAudioCodec(
  codec: string | undefined,
  caps: PlaybackCapabilities = capabilities(),
): boolean {
  if (!codec) {
    return true;
  }
  if (codec === UNNAMED_CODEC) {
    return false;
  }
  const known = Object.entries(caps.audio).find(([name]) => name === codec);
  return known === undefined || known[1];
}

/** Whether the single-stream HLS master can carry every audio track as an
 * alternate rendition, making language switches in-place. */
export function canSeamlessAudioSwitch(
  item: MediaItem,
  caps: PlaybackCapabilities = capabilities(),
): boolean {
  if (!canDirectPlay(item, caps).canDirectPlay) {
    return false;
  }
  return audioTracksOf(item).length > 1;
}

/**
 * For a master stream, whether audio must be transcoded to stereo AAC (true) or
 * can be stream-copied (false). Copy preserves surround and needs EVERY track to
 * be natively decodable and fMP4-copy-safe here. Unprobed audio must be AAC:
 * stream-copying a codec the browser cannot decode stalls the load on
 * `HAVE_NOTHING`.
 */
export function masterNeedsAac(
  item: MediaItem,
  caps: PlaybackCapabilities = capabilities(),
): boolean {
  const tracks = audioTracksOf(item);
  if (tracks.length === 0) {
    return true;
  }
  return !tracks.every(
    (t) => !!t.codec && canDecodeAudioCodec(t.codec, caps) && FMP4_COPY_CODECS.has(t.codec),
  );
}

/**
 * Track selection must key off this, never the array order: the server can serve
 * `item.audioTracks` in a different order than the player last saw.
 */
export interface AudioTrackId {
  index: number;
  language: string | null;
  title: string | null;
  channels: number | null;
}

export function audioTrackId(t: AudioTrack): AudioTrackId {
  return {
    index: t.index,
    language: t.language ?? null,
    title: t.title ?? null,
    channels: t.channels ?? null,
  };
}

function sameIdentity(t: AudioTrack, want: AudioTrackId): boolean {
  const have = audioTrackId(t);
  return (
    have.language === want.language && have.title === want.title && have.channels === want.channels
  );
}

const titleKey = (title: string | null) => title?.trim().toLowerCase() ?? '';

function languageScore(have: string | null, want: string | null): number {
  if (want != null && have != null) {
    return have.toLowerCase() === want.toLowerCase() ? 100 : 0;
  }
  return want == null && have == null ? 20 : 0;
}

function scoreMatch(t: AudioTrack, want: AudioTrackId): number {
  const have = audioTrackId(t);
  const channels = want.channels != null && have.channels === want.channels ? 10 : 0;
  const title = titleKey(want.title);
  const titled = title !== '' && titleKey(have.title) === title ? 5 : 0;
  return languageScore(have.language, want.language) + channels + titled;
}

/**
 * Resolve a wanted audio identity to the audio-relative index to select (what
 * `hls.audioTrack` / a Safari `video.audioTracks` slot expects), tolerating a
 * reordered track list.
 */
export function resolveAudioRelativeIndex(tracks: AudioTrack[], want: AudioTrackId): number {
  const exact = tracks.find((t) => t.index === want.index);
  if (exact && sameIdentity(exact, want)) {
    return exact.index;
  }

  let best: AudioTrack | null = null;
  let bestScore = 0;
  for (const t of tracks) {
    const s = scoreMatch(t, want);
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }
  if (best) {
    return best.index;
  }

  const def = tracks.find((t) => t.default);
  return def?.index ?? tracks[0]?.index ?? 0;
}
