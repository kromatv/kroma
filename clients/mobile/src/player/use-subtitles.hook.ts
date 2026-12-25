import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { DownloadedSub } from '@kromatv/client/subtitles';
import { type Cue, cueTextAt, LANG_OFF } from '@kromatv/core';
import { useEffect, useState } from 'react';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { type ChosenTracks, openingSubtitle } from '#mobile/lib/chosen-tracks';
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

interface Listed {
  tracks: SubView[];
  complete: boolean;
}

function useSubtitleTracks({ client, item, offline }: SubtitledTitle): Listed {
  const [generated, setGenerated] = useState<DownloadedSub[] | null>(null);
  useEffect(() => {
    if (offline) {
      return undefined;
    }
    let cancelled = false;
    client.subtitles
      .downloaded(item.id)
      .then((found) => !cancelled && setGenerated(found))
      .catch(() => !cancelled && setGenerated([]));
    return () => {
      cancelled = true;
    };
  }, [client, item.id, offline]);

  return offline
    ? { tracks: downloadedTracks(offline), complete: true }
    : { tracks: streamedTracks(client, item, generated ?? []), complete: generated !== null };
}

/** What a title is opened with: the subtitle the viewer picked in it, and the
 *  language of their account. */
interface OpensOn {
  chosen?: ChosenTracks['subtitle'];
  preferredLanguage?: string | null;
}

const isGenerated = (chosen: OpensOn['chosen']): boolean =>
  chosen !== undefined && chosen !== LANG_OFF && chosen.generated;

const mayOpen = ({ tracks, complete }: Listed, chosen: OpensOn['chosen']): boolean =>
  tracks.length > 0 && (complete || !isGenerated(chosen));

/** The subtitles of a title and the one on screen. A title opens on the one
 * `openingSubtitle` finds, once the server listed the generated ones if the
 * viewer picked one of those; `pick` decides from then on. A track that cannot
 * be read goes to `failed` and off the screen. */
export function useSubtitles({
  chosen,
  preferredLanguage,
  ...title
}: SubtitledTitle & OpensOn): Subtitles {
  const listed = useSubtitleTracks(title);
  const { tracks } = listed;
  const [selection, setSelection] = useState(UNOPENED);
  const { item } = title;
  if (selection.title !== item.id && mayOpen(listed, chosen)) {
    const active = openingSubtitle(tracks, { item, chosen, language: preferredLanguage });
    setSelection({ ...UNOPENED, title: item.id, active });
  }
  const { active, loaded, failed } = selection;
  const track = tracks.find(({ index }) => index === active);

  useEffect(() => (track ? readTrack(track, setSelection) : undefined), [track]);

  const cues = loaded?.index === active ? loaded.cues : null;
  const cueAt = (absSec: number) => cueTextAt(cues ?? [], absSec);
  const pick = (index: number | null) => setSelection((current) => ({ ...current, active: index }));
  return { tracks, active, pick, cueAt, loading: cues === null && track !== undefined, failed };
}
