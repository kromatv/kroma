import type { MediaItem } from '@kromatv/client/media';
import {
  audioTrackId,
  audioTracksOf,
  type DirectPlayVerdict,
  resolveAudioRelativeIndex,
} from '@kromatv/core';
import type { AudioFilterMode, PlaneRect } from '@kromatv/ui';

/** Why a title stopped, as the player renders it: a direct-play verdict without
 * the verdict, because the reasons are the same reasons. */
export type PlayerFailure = Omit<DirectPlayVerdict, 'canDirectPlay'>;

/** Normalised lifecycle callbacks the hook subscribes to (absolute seconds). */
export interface EngineListeners {
  onTime: (sec: number) => void;
  onDuration: (sec: number) => void;
  onBuffered: (sec: number | null) => void;
  onPlay: () => void;
  onPause: () => void;
  onWaiting: () => void;
  onPlaying: () => void;
  onEnded: () => void;
  onError: () => void;
  onReady: () => void;
  onAudioFilterUnavailable?: () => void;
  // The picture's display ratio, as the decoder gives it. Without it the catalogue's dimensions
  // count, which are wrong only for an anamorphic source.
  onAspect?: (aspect: number) => void;
  // Only the native backend fires this: its player is a value it replaces, and the view would keep
  // drawing a released one.
  onSurfaceChange?: () => void;
}

/** The uniform surface the hook + UI talk to, regardless of backend. */
export interface TvEngine {
  readonly kind: 'video' | 'avplay' | 'mpv' | 'vlc';
  play(): void;
  pause(): void;
  isPaused(): boolean;
  position(): number;
  duration(): number;
  /** How far ahead the backend holds, in absolute seconds, or `null` when it
   *  has no buffered range to report - libVLC's Android binding exposes how
   *  full its own cache is, which is not the same thing and must not be dressed
   *  up as one. */
  bufferedEnd(): number | null;
  seekTo(absSec: number): void;
  // Moves the playhead a little to free a decoder. Not a seek, which may load the stream again.
  nudge(): void;
  // Frees a playhead that stopped with buffer ahead. `false` where the caller should `restart`.
  recoverStall?(): boolean;
  /** Whether the open stream moves by itself to the address in use when the
   *  client's route changes. Left out by an engine whose player holds on to the
   *  one it was opened at. */
  followsRoute?(): boolean;
  // Rebuild the source at `absSec`, discarding whatever the backend still holds.
  restart(absSec: number): void;
  setAudioRendition(rendition: number): void;
  // `null` for fullscreen. Only AVPlay and mpv have a plane to resize.
  setRect?(rect: PlaneRect | null): void;
  // Only the native engines have a DSP; the page filters its own element with Web Audio.
  setAudioFilter?(mode: AudioFilterMode): void;
  // An engine that cannot know says yes, and corrects itself with `onAudioFilterUnavailable`.
  audioFilterSupported?(): boolean;
  /** Whether this backend, on this device, plays at 0.95x to 1.05x with the pitch
   *  kept and no seek or rebuffer (`docs/reference/tv-playback-rate.md`). */
  canChangeRate(): boolean;
  // Playback speed, as a multiple of normal: a no-op where `canChangeRate` fails.
  setRate?(rate: number): void;
  /** How loud the film plays against what the set is turned up to, from 0 to 1.
   *  Left out by an engine whose platform has no volume of its own for it. */
  setGain?(gain: number): void;
  // Rows for the stats panel that only this engine can answer, already translated.
  debugRows?(): { label: string; value: string }[];
  destroy(): void;
}

/** Which surface an engine renders through. Derived from {@link TvEngine} so the
 * two backends cannot drift from the engines they actually build. */
export type Surface = TvEngine['kind'];

/** The audio-relative rendition to select for the chosen track, resolved from
 * a stable identity so a reordered track list still picks the right language.
 * Platform-neutral, so it lives here rather than in either backend half. */
export function renditionFor(item: MediaItem, audioIndex: number): number {
  const tracks = audioTracksOf(item);
  const want =
    tracks.find((t) => t.index === audioIndex) ?? tracks.find((t) => t.default) ?? tracks[0];
  if (!want) {
    return 0;
  }
  return resolveAudioRelativeIndex(tracks, audioTrackId(want));
}

/** One track from `getTotalTrackInfo()`. `extra_info` is a JSON string. */
export interface AvplayTrack {
  index: number;
  type: 'VIDEO' | 'AUDIO' | 'TEXT' | (string & {});
  extra_info?: string;
}

export interface AvplayListeners {
  onbufferingstart?: () => void;
  onbufferingcomplete?: () => void;
  onbufferingprogress?: (percent: number) => void;
  oncurrentplaytime?: (ms: number) => void;
  onstreamcompleted?: () => void;
  onerror?: (err: unknown) => void;
  onevent?: (type: string, data: unknown) => void;
}

export interface AvplayApi {
  open(url: string): void;
  close(): void;
  prepareAsync(onSuccess: () => void, onError: (e: unknown) => void): void;
  play(): void;
  pause(): void;
  stop(): void;
  seekTo(ms: number, onSuccess?: () => void, onError?: (e: unknown) => void): void;
  getCurrentTime(): number;
  getDuration(): number;
  getState(): string;
  setDisplayRect(x: number, y: number, w: number, h: number): void;
  setStreamingProperty(kind: string, value: string): void;
  getTotalTrackInfo(): AvplayTrack[];
  setSelectTrack(type: 'AUDIO' | 'TEXT' | 'VIDEO', index: number): void;
  setSilentSubtitle(on: boolean): void;
  suspend(): void;
  restore(url: string, ms: number, state: string): void;
  setListener(listeners: AvplayListeners): void;
}

type AvplayGlobal = { webapis?: { avplay?: AvplayApi } };

/** The native AVPlay API when running on a Tizen device, else `null`. */
export function getAvplay(): AvplayApi | null {
  const w = globalThis as unknown as AvplayGlobal;
  return w.webapis?.avplay ?? null;
}

/** Whether to drive playback through native AVPlay (Tizen only). */
export function avplayAvailable(): boolean {
  return getAvplay() != null;
}

// Reached through Tauri's `window.__TAURI__`, so nothing here depends on Tauri and a plain browser
// has none.

/** The slice of Tauri's global API the mpv engine uses. */
export interface TauriBridge {
  core: { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
  event: {
    listen(event: string, cb: (e: { payload: unknown }) => void): Promise<() => void>;
  };
}

/** Tauri's injected global API when running inside the Steam Deck shell, else null. */
export function getTauri(): TauriBridge | null {
  const w = globalThis as unknown as { __TAURI__?: Partial<TauriBridge> };
  const t = w.__TAURI__;
  return t?.core?.invoke && t?.event?.listen ? (t as TauriBridge) : null;
}

/** Whether this bundle ships Shaka Player. The legacy tier's build defines
 * `globalThis.__KROMA_LEGACY_TIER__` to a literal `true`, which also lets the
 * html engine's shaka import fold away: the engines that tier serves fail
 * Shaka's own support check, and the inlined IIFE would carry the whole
 * library anyway. A property read, not a bare global, so every other runtime
 * (vitest, Metro, the modern shells) resolves it to a plain `undefined`. */
export function shakaAvailable(): boolean {
  return !(globalThis as { __KROMA_LEGACY_TIER__?: boolean }).__KROMA_LEGACY_TIER__;
}

/** The Linux desktop shell, the only one with the WebKitGTK DMABUF knob. There
 *  mpv draws into a plane the shell itself cuts into the page: the shell measures
 *  the picture's box on screen and owns mpv's margins along with the plane's
 *  shape, so the engine must not write them. */
export function isLinuxDesktopShell(): boolean {
  if (getTauri() == null) {
    return false;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return /Linux/i.test(ua) && !/Android/i.test(ua);
}

/** Only the Linux desktop shell spawns mpv (the Deck's VA-API path); on macOS
 * the WKWebView decodes HEVC via VideoToolbox, so we use the in-page
 * `<video>` engine there instead of a second window. */
export function mpvAvailable(): boolean {
  if (getTauri() == null) {
    return false;
  }
  if (isLinuxDesktopShell()) {
    return true;
  } // Deck: mpv binary
  // macOS: the in-process libmpv engine flags itself in Rust `setup` once it's up.
  return '__KROMA_MPV__' in globalThis;
}
