import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { PictureQuality } from '@kromatv/core';
import type { AudioFilterMode } from '@kromatv/ui';
import type { AudioTrack, VideoPlayer } from 'expo-video';
import type { PlaybackFailure } from '../playback-failure';

// Further ahead, a master may not be written yet, so the seek opens it again there.
export const NATIVE_SEEK_AHEAD = 60;

/** How long a seek may take before the place the player tells counts again. */
export const SETTLES_MS = 3000;

export interface EngineState {
  cur: number;
  dur: number;
  buffered: number;
  playing: boolean;
  waiting: boolean;
  ready: boolean;
  failed: boolean;
  failure?: PlaybackFailure | null;
  endedNonce: number;
  mode: 'direct' | 'master';
  audioIndex: number;
  filter: AudioFilterMode;
  quality: PictureQuality;
}

export interface Engine extends EngineState {
  player: VideoPlayer;
  // True when playing a downloaded local file: no server, so audio switches
  // ride the native player's track selection, and server DSP is unavailable.
  offline: boolean;
  // Local file's native tracks (offline only; empty online). The offline
  // picker lists these, and `setAudio`'s index is an ordinal into this list.
  localAudio: AudioTrack[];
  togglePlay(): void;
  seekTo(abs: number): void;
  skip(delta: number): void;
  setAudio(index: number): void;
  setFilter(mode: AudioFilterMode): void;
  setQuality(quality: PictureQuality): void;
  setRate(rate: number): void;
  rate: number;
  positionSec(): number;
  // Safe to call twice.
  shutdown(): void;
}

/** What the chrome's transport reads and drives. A film's engine is one, and so
 * is a clip's. */
export type Transport = Pick<
  Engine,
  'player' | 'cur' | 'dur' | 'buffered' | 'playing' | 'waiting' | 'togglePlay' | 'seekTo' | 'skip'
>;

/** The engine's mutable state. Held in a ref, not in React state: the event
 * handlers read and write it many times per second, and none of it may trigger
 * a render on its own. */
export interface EngineCore {
  active: boolean;
  terminal: boolean;
  sourceUri: string;
  mode: 'direct' | 'master';
  // The source was opened before its start was known, which the server had promised to have ready.
  wasReady: boolean;
  baseSec: number;
  elSec: number;
  bufSec: number;
  fellBack: boolean;
  refusedVideoCodecs: readonly string[];
  // A copied sound was refused, so the next one is made AAC.
  forceAac: boolean;
  resumeOnLoad: boolean;
  pendingSeek: number | null;
  // The place a copy is being opened at, until its real start is known.
  openingAt: number | null;
  // Until then, the player may still tell the place it was sent away from.
  settlesBy: number;
  audioIndex: number;
  filter: AudioFilterMode;
  quality: PictureQuality;
  loadId: number;
  subtitle: string | null;
  // ExoPlayer sends a spurious ENDED before the start.
  started: boolean;
  endedNonce: number;
}

/** What the engine shows, drawn by React. */
export interface EngineView extends EngineState {
  localAudio: AudioTrack[];
  rate: number;
}

/** One title on one native player: what every part of the engine works on.
 * Without a `localUri` the title streams from the server. */
export interface EngineRig {
  client: KromaClient;
  item: MediaItem;
  localUri?: string;
  player: VideoPlayer;
  core: EngineCore;
  show: (patch: Partial<EngineView>) => void;
}

/** Whether the engine still answers: neither shut down nor given up. */
export function isLive(core: EngineCore): boolean {
  return core.active && !core.terminal;
}

/** Whether load `id` is still the one the engine waits for. */
export function isCurrent(core: EngineCore, id: number): boolean {
  return isLive(core) && core.loadId === id;
}

/** Where playback stands in the title, whichever source plays it, or the place
 * it is on its way to. */
export function positionOf(core: EngineCore): number {
  return core.openingAt ?? core.baseSec + core.elSec;
}

/** The playhead and the end of what is held ahead of it, as the screen shows them. */
export function clockOf(core: EngineCore): Pick<EngineView, 'cur' | 'buffered'> {
  return { cur: positionOf(core), buffered: core.baseSec + Math.max(core.elSec, core.bufSec) };
}

/** Stable identity for a native audio track, including same-language variants. */
export function nativeTrackKey(t: AudioTrack): string {
  return t.id ?? `${t.language}|${t.label}`;
}

export function patchCore(core: EngineCore, patch: Partial<EngineCore>): void {
  Object.assign(core, patch);
}

export function nextLoadId(core: EngineCore): number {
  core.loadId += 1;
  return core.loadId;
}

export function patchPlayer(
  player: VideoPlayer,
  patch: Partial<
    Pick<VideoPlayer, 'muted' | 'currentTime' | 'audioTrack' | 'subtitleTrack' | 'playbackRate'>
  >,
): void {
  Object.assign(player, patch);
}
