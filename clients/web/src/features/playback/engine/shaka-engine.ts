import {
  type BufferPlan,
  type FailureRoute,
  type ShakaPlayable,
  startShakaMaster,
  type StreamAddresses,
} from '@kromatv/core';
import { z } from 'zod';
import { lookAhead, type ShakaTold } from '#web/features/playback/engine/look-ahead';
import { type ShakaCushioned, startSooner } from '#web/features/playback/engine/start-sooner';
import { clearSource } from '#web/features/playback/engine/media-source';
import { askApart, type ShakaLibrary } from '#web/features/playback/engine/shaka-apart';
import type { FilmLine, Piece } from '#web/features/playback/engine/film-line';
import {
  answerFrom,
  type ReadMaster,
  type ShakaNetworking,
} from '#web/features/playback/engine/read-master';

/** The subset of Shaka's live `getStats()` snapshot the stats panel reads; bandwidth
 * is bits/s, times are seconds. */
export interface ShakaStatsLike {
  streamBandwidth: number;
  estimatedBandwidth: number;
  stallsDetected: number;
  bufferingTime: number;
  bytesDownloaded: number;
  currentCodecs: string;
  droppedFrames: number;
  decodedFrames: number;
}

/** The slice of the Shaka Player API this engine touches, typed structurally
 * rather than pulling Shaka's generated namespace types into the hook. */
export interface ShakaPlayerLike extends ShakaPlayable, ShakaCushioned, ShakaTold {
  getNetworkingEngine(): ShakaNetworking | null;
  destroy(): Promise<void>;
  getStats(): ShakaStatsLike;
  retryStreaming(retryDelaySeconds?: number): boolean;
  addEventListener(
    type: 'error' | 'buffering' | 'segmentappended' | 'manifestupdated',
    listener: (event: { detail?: unknown }) => void,
  ): void;
}

interface ShakaStatic extends ShakaLibrary {
  Player: { new (): ShakaPlayerLike; isBrowserSupported(): boolean };
  polyfill: { installAll(): void };
}

const ShakaModule = z.object({
  default: z.custom<ShakaStatic>((shaka) => shaka instanceof Object),
});

export interface ShakaAttachment extends FailureRoute {
  v: HTMLVideoElement;
  url: string;
  plan: BufferPlan;
  addresses: StreamAddresses;
  /** What Shaka plays in place of `url` where it has been read already. */
  master?: ReadMaster | null;
  shakaRef: { current: ShakaPlayerLike | null };
}

const MEDIA_ERR_ABORTED = 1;

interface LoadedShaka {
  shaka: ShakaStatic;
  line: Pick<FilmLine<Piece>, 'follow'>;
}

async function loadShaka(): Promise<LoadedShaka> {
  const module = await import('shaka-player/dist/shaka-player.hls-es2021.js');
  const shaka = ShakaModule.parse(module).default;
  return { shaka, line: askApart(shaka) };
}

/** Fetches Shaka ahead of the stream it will play. */
export function prepareShaka(): void {
  loadShaka().catch(() => undefined);
}

async function startShaka(
  { shaka, line }: LoadedShaka,
  attachment: ShakaAttachment,
  { stale, onMediaError }: { stale: () => boolean; onMediaError: () => void },
): Promise<void> {
  const { v, url, master, shakaRef } = attachment;
  shaka.polyfill.installAll();
  if (!shaka.Player.isBrowserSupported()) {
    v.src = url;
    return;
  }
  const player = new shaka.Player();
  shakaRef.current = player;
  v.addEventListener('error', onMediaError);
  if (master) {
    playFrom(player, master, stale);
    if (master.last) {
      line.follow(master.last);
    }
  }
  // Relative to the anchored stream, as for hls.js.
  await startShakaMaster(player, {
    ...attachment,
    url: master?.from ?? url,
    media: v,
    startSec: 0,
    route: attachment,
    stale,
  });
}

function playFrom(player: ShakaPlayerLike, master: ReadMaster, stale: () => boolean): void {
  answerFrom(player, master);
  if (master.startable) {
    startSooner(player, master.startable, stale);
    lookAhead(player, stale);
  }
}

/** Plays an anchored master through Shaka, or through the element in a browser
 * Shaka does not support. The answer takes the engine off. */
export function attachShaka(attachment: ShakaAttachment): () => void {
  const { v, shakaRef, onGiveUp } = attachment;
  let destroyed = false;
  const stale = () => destroyed;
  const onMediaError = () => {
    if (!destroyed && v.error?.code !== MEDIA_ERR_ABORTED) {
      onGiveUp();
    }
  };

  void loadShaka().then(async (loaded) => {
    if (!destroyed) {
      await startShaka(loaded, attachment, { stale, onMediaError });
    }
  });

  return () => {
    destroyed = true;
    v.removeEventListener('error', onMediaError);
    void shakaRef.current?.destroy();
    shakaRef.current = null;
    clearSource(v);
  };
}
