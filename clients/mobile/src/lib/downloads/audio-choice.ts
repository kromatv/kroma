import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import { matchesLang } from '@kromatv/core';
import type { DeviceStore } from '@kromatv/ui/device-store';
import { isTurnedOn } from '../device-switch';

/** The device setting that narrows downloads to the profile's audio language. */
export const ONLY_MY_AUDIO = 'kroma.downloads.onlyMyAudio';

/** Whether downloads on this device keep only the profile's audio language. */
export function keepsOnlyMyAudio(store: DeviceStore | null): boolean {
  return isTurnedOn(store, ONLY_MY_AUDIO);
}

/** The audio tracks a download keeps, by `index`: those in `language`, or null
 * for every track when that narrows nothing (no language, none in it, or all). */
export function keptAudio(item: MediaItem, language: string | null): number[] | null {
  const kept = item.audioTracks
    .filter((track) => matchesLang(language, track.language))
    .map((track) => track.index);
  return kept.length > 0 && kept.length < item.audioTracks.length ? kept : null;
}

/** The audio a smaller download keeps: the tracks in `language`, or the one the
 * title plays first, since each weighs a good part of the picture. */
export function smallestAudio(item: MediaItem, language: string | null): number[] | null {
  const first = item.audioTracks.find((track) => track.default) ?? item.audioTracks[0];
  const spoken = item.audioTracks.some((track) => matchesLang(language, track.language));
  if (spoken || !first) {
    return keptAudio(item, language);
  }
  return [first.index];
}

const renumbered = (track: AudioTrack, index: number): AudioTrack => ({ ...track, index });

/** The title as its downloaded file holds it: only the kept tracks, numbered in
 * file order, which is the order the offline player picks them by. */
export function withKeptAudio(item: MediaItem, kept: number[] | null): MediaItem {
  if (!kept) {
    return item;
  }
  const audioTracks = [...item.audioTracks]
    .filter((track) => kept.includes(track.index))
    .sort((a, b) => a.index - b.index)
    .map((track, index) => renumbered(track, index));
  const audio = audioTracks.find((track) => track.default) ?? audioTracks[0] ?? null;
  return { ...item, audioTracks, audio };
}
