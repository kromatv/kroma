import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { preferredSubIndex } from '@kromatv/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  filmViews,
  generatedViews,
  type SubView,
} from '#tv/features/playback/player/subtitle-views';
import { useFailedTracks } from '#tv/features/playback/player/use-failed-tracks.hook';
import {
  useCompleteTracks,
  useGeneratedSubs,
} from '#tv/features/playback/player/use-served-subtitles.hook';

export interface SubtitleSelection {
  rendered: SubView[];
  options: (number | null)[];
  active: number | null;
  pick: (index: number | null) => void;
  drop: (index: number) => void;
  reload: () => void;
}

/** Resolves an item's renderable subtitle tracks (the film's own + on-device
 * generated) and tracks the active selection. The custom <TvSubtitles> layer
 * renders cues itself, so "picking" is just state. `subtitleLanguage` is the
 * account's preference: a code auto-enables that track when the film has it, `off`
 * (or nothing) leaves subtitles off. A generated track is never turned on behind
 * the viewer's back. */
export function useSubtitleSelection(
  client: KromaClient,
  item: MediaItem,
  subtitleLanguage?: string | null,
): SubtitleSelection {
  const [active, setActive] = useState<number | null>(null);
  const { generated, reload } = useGeneratedSubs(client, item.id);
  const complete = useCompleteTracks(client, item.id);
  const { failed, fail } = useFailedTracks(item.id);

  const filmTracks = useMemo(
    () => filmViews(client, item.id, complete ?? item.subtitles),
    [client, item, complete],
  );

  const appliedRef = useRef<string | null>(null);
  useEffect(() => {
    const round = `${item.id}:${complete !== null}`;
    if (appliedRef.current === round) {
      return;
    }
    appliedRef.current = round;
    setActive(preferredSubIndex(filmTracks, subtitleLanguage));
  }, [item.id, complete, filmTracks, subtitleLanguage]);

  const rendered = useMemo(
    () =>
      [...filmTracks, ...generatedViews(client, generated)].filter(
        ({ index }) => !failed.has(index),
      ),
    [client, filmTracks, generated, failed],
  );
  const options = useMemo(() => [null, ...rendered.map(({ index }) => index)], [rendered]);

  const drop = useCallback(
    (index: number) => {
      fail(index);
      setActive((current) => (current === index ? null : current));
    },
    [fail],
  );

  return { rendered, options, active, pick: setActive, drop, reload };
}
