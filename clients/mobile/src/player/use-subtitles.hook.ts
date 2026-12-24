import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { DownloadedSub } from '@kromatv/client/subtitles';
import { type Cue, cueTextAt, preferredSubIndex } from '@kromatv/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { readCues } from './subtitle-cues';
import { downloadedTracks, streamedTracks, type SubView } from './subtitle-tracks';

export interface Subtitles {
  tracks: SubView[];
  active: number | null;
  pick(index: number | null): void;
  cueAt(absSec: number): string;
  loading: boolean;
  failed: ReadonlySet<number>;
}

interface SubtitledTitle {
  client: KromaClient;
  item: MediaItem;
  offline?: DownloadEntry;
}

interface Selection {
  title: string | null;
  active: number | null;
  loaded: { index: number; cues: Cue[] } | null;
  failed: ReadonlySet<number>;
}

const UNOPENED: Selection = { title: null, active: null, loaded: null, failed: new Set() };

type Step = (selection: Selection) => Selection;

const showing =
  (index: number, cues: Cue[]): Step =>
  (selection) => ({ ...selection, loaded: { index, cues } });

const without =
  (index: number): Step =>
  (selection) => ({
    ...selection,
    active: null,
    failed: new Set(selection.failed).add(index),
  });

function readTrack({ index, url }: SubView, take: (step: Step) => void): () => void {
  let cancelled = false;
  const settle = (step: Step) => !cancelled && take(step);
  readCues(url)
    .then((cues) => settle(showing(index, cues)))
    .catch(() => settle(without(index)));
  return () => {
    cancelled = true;
  };
}

function useSubtitleTracks({ client, item, offline }: SubtitledTitle): SubView[] {
  const [generated, setGenerated] = useState<DownloadedSub[]>([]);
  useEffect(() => {
    if (offline) {
      return undefined;
    }
    let cancelled = false;
    client.subtitles
      .downloaded(item.id)
      .then((found) => !cancelled && setGenerated(found))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, item.id, offline]);

  return useMemo(
    () => (offline ? downloadedTracks(offline) : streamedTracks(client, item, generated)),
    [client, item, generated, offline],
  );
}

/** The subtitles of a title and the one on screen. A title opens on the track
 * of `preferredLanguage`, once; `pick` decides from then on. A track that
 * cannot be read goes to `failed` and off the screen. */
export function useSubtitles({
  preferredLanguage,
  ...title
}: SubtitledTitle & { preferredLanguage?: string | null }): Subtitles {
  const tracks = useSubtitleTracks(title);
  const [selection, setSelection] = useState(UNOPENED);
  const titleId = title.item.id;
  if (selection.title !== titleId && tracks.length > 0) {
    const active = preferredSubIndex(tracks, preferredLanguage);
    setSelection({ ...UNOPENED, title: titleId, active });
  }
  const { active, loaded, failed } = selection;
  const track = tracks.find(({ index }) => index === active);

  useEffect(() => (track ? readTrack(track, setSelection) : undefined), [track]);

  const cues = loaded?.index === active ? loaded.cues : null;
  const cueAt = useCallback((absSec: number) => cueTextAt(cues ?? [], absSec), [cues]);
  const pick = useCallback(
    (index: number | null) => setSelection((current) => ({ ...current, active: index })),
    [],
  );
  return { tracks, active, pick, cueAt, loading: cues === null && track !== undefined, failed };
}
