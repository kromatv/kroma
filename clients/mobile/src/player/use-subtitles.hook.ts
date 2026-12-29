import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import type { DownloadedSub } from '@kromatv/client/subtitles';
import { type Cue, cueTextAt, LANG_OFF } from '@kromatv/core';
import type { PictureSubtitles } from '@kromatv/ui';
import { type ComponentProps, useEffect, useState } from 'react';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { type ChosenTracks, openingSubtitle } from '#mobile/lib/chosen-tracks';
import { readCues, readText } from './subtitle-cues';
import { downloadedTracks, streamedTracks, type SubView } from './subtitle-tracks';
import { whenAnswered } from '@kromatv/core/react';

type PictureTrack = Pick<
  ComponentProps<typeof PictureSubtitles>,
  'url' | 'seconds' | 'read' | 'onFailed'
>;

export interface Subtitles {
  tracks: SubView[];
  active: number | null;
  pick(index: number | null): void;
  cueAt(absSec: number): string;
  /** The track on screen when it is the pictures of a disc, for the kit to draw. */
  pictures: PictureTrack | null;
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

const readTrack = ({ index, url }: SubView, take: (step: Step) => void) =>
  whenAnswered(
    readCues(url),
    (cues) => take(showing(index, cues)),
    () => take(without(index)),
  );

const picturesOf = (
  { index, url, pictures }: SubView,
  take: (step: Step) => void,
): PictureTrack | null =>
  pictures
    ? { url, seconds: pictures, read: readText, onFailed: () => take(without(index)) }
    : null;

function useText(
  track: SubView | undefined,
  loaded: Selection['loaded'],
  take: (step: Step) => void,
): Pick<Subtitles, 'cueAt' | 'loading'> {
  useEffect(() => (track ? readTrack(track, take) : undefined), [track, take]);

  const cues = track && loaded?.index === track.index ? loaded.cues : null;
  return {
    cueAt: (absSec) => cueTextAt(cues ?? [], absSec),
    loading: track !== undefined && cues === null,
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
    return whenAnswered(client.subtitles.downloaded(item.id), setGenerated, () => setGenerated([]));
  }, [client, item.id, offline]);

  return offline
    ? { tracks: downloadedTracks(offline), complete: true }
    : { tracks: streamedTracks(client, item, generated ?? []), complete: generated !== null };
}

/** What a title is opened with: the subtitle the viewer picked in it, and the
 *  language of their account. */
interface OpensOn {
  chosen?: NonNullable<ChosenTracks['subtitle']>;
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

  const pictures = track ? picturesOf(track, setSelection) : null;
  const text = useText(pictures ? undefined : track, loaded, setSelection);
  const pick = (index: number | null) => setSelection((current) => ({ ...current, active: index }));
  return { tracks, active, pick, pictures, failed, ...text };
}
