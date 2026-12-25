import { ItemId, type MediaItem } from '@kromatv/client/media';
import {
  type AudioCandidate,
  LANG_OFF,
  langBase,
  preferredAudioIndex,
  preferredSubIndex,
  refineTrackLang,
  type SubtitleCandidate,
} from '@kromatv/core';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { z } from 'zod';

const TrackMark = z.object({
  itemId: ItemId,
  index: z.number(),
  language: z.string().nullable(),
  title: z.string().nullable(),
  forced: z.boolean(),
  generated: z.boolean(),
});
type TrackMark = z.infer<typeof TrackMark>;

const ChosenTracks = z.object({
  audio: TrackMark.optional(),
  subtitle: z.union([TrackMark, z.literal(LANG_OFF)]).optional(),
});

/** The tracks a viewer picked in a title, by what tells them apart in another
 *  file: `off` for no subtitle, nothing for a kind they never picked. */
export type ChosenTracks = z.infer<typeof ChosenTracks>;

type Track = AudioCandidate & Pick<SubtitleCandidate, 'forced' | 'generated'>;

/** The key chosen tracks are kept under. */
export const CHOSEN_TRACKS: QueryKey = ['chosenTracks'];

const keyOf = ({ id, showId }: MediaItem): QueryKey => [...CHOSEN_TRACKS, showId ?? id];

/** What the viewer last picked in a film, or in any episode of the series of an
 *  episode. */
export function chosenTracks(queryClient: QueryClient, item: MediaItem): ChosenTracks {
  const kept = ChosenTracks.safeParse(queryClient.getQueryData(keyOf(item)));
  return kept.success ? kept.data : {};
}

/** Keeps a pick, beside the one of the other kind. */
export function chooseTracks(
  queryClient: QueryClient,
  item: MediaItem,
  picked: ChosenTracks,
): void {
  queryClient.setQueryData(keyOf(item), { ...chosenTracks(queryClient, item), ...picked });
}

/** What tells the track at `index` of `item` apart, undefined when there is
 *  none there. */
export function markOf(
  item: MediaItem,
  tracks: readonly Track[],
  index: number,
): TrackMark | undefined {
  const track = tracks.find((candidate) => candidate.index === index);
  return (
    track && {
      itemId: item.id,
      index,
      language: track.language ?? null,
      title: track.title ?? null,
      forced: track.forced ?? false,
      generated: track.generated ?? false,
    }
  );
}

function isAlike(track: Track, mark: TrackMark): boolean {
  return (
    langBase(track.language) === langBase(mark.language) &&
    (track.forced ?? false) === mark.forced &&
    (track.generated ?? false) === mark.generated
  );
}

/** What decides the track a title opens on: the viewer's pick in it, then the
 *  language of their account. */
export interface OpeningChoice<Pick> {
  item: MediaItem;
  chosen: Pick | undefined;
  language: string | null | undefined;
}

function sameTrack<T extends Track>(
  tracks: readonly T[],
  { item, chosen }: Pick<OpeningChoice<TrackMark>, 'item' | 'chosen'>,
): T | undefined {
  if (!chosen) {
    return undefined;
  }
  const alike = tracks.filter((track) => isAlike(track, chosen));
  return (
    alike.find(({ index }) => item.id === chosen.itemId && index === chosen.index) ??
    alike.find(({ title }) => (title ?? null) === chosen.title)
  );
}

/** The audio track a title opens on, null for the file's own first. */
export function openingAudio(
  tracks: readonly AudioCandidate[],
  { item, chosen, language }: OpeningChoice<TrackMark>,
): number | null {
  return (
    sameTrack(tracks, { item, chosen })?.index ??
    preferredAudioIndex(tracks, refineTrackLang(chosen?.language, chosen?.title)) ??
    preferredAudioIndex(tracks, language)
  );
}

/** The subtitle a title opens on, null for none. */
export function openingSubtitle(
  tracks: readonly SubtitleCandidate[],
  { item, chosen, language }: OpeningChoice<TrackMark | typeof LANG_OFF>,
): number | null {
  if (chosen === LANG_OFF) {
    return null;
  }
  const picked =
    sameTrack(tracks, { item, chosen }) ??
    (chosen && tracks.find((track) => isAlike(track, chosen)));
  return picked?.index ?? preferredSubIndex(tracks, language);
}
