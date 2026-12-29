import type { SessionStorage } from '@kromatv/client';
import { type AudioFilterMode, storedAudioFilter } from '@kromatv/ui';
import type { Surface } from '#tv/shared/playback/engine';

/** Where a title is drawn, and whether KV1 can make its sound. */
export interface SoundMaker {
  surface: Surface;
  hasKv1: boolean;
}

/** Whether the engine is told the sound mode: always where it draws on a plane of
 * its own, and only with KV1 where it is the platform's video player. */
export function tellsFilter({ surface, hasKv1 }: SoundMaker): boolean {
  return surface !== 'video' || hasKv1;
}

/** The sound mode an engine opens a title with. */
export function openingFilter(store: SessionStorage | null, maker: SoundMaker): AudioFilterMode {
  return tellsFilter(maker) ? storedAudioFilter(store) : 'off';
}
