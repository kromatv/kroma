import type { MediaItem } from '@kromatv/client/media';
import { LANG_OFF } from '@kromatv/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  type ChosenTracks,
  chooseTracks,
  chosenTracks,
  markOf,
  openingAudio,
} from '#mobile/lib/chosen-tracks';
import type { Engine } from './engine';
import { audioCandidates } from './track-options';
import type { Subtitles } from './use-subtitles.hook';

/** What the viewer picked in `item` before it opened. */
export function useChosenTracks(item: MediaItem): ChosenTracks {
  const queryClient = useQueryClient();
  const [chosen] = useState(() => chosenTracks(queryClient, item));
  return chosen;
}

/** Puts a download on the track `openingAudio` finds in it, once: its file only
 *  says which tracks it holds after it opened. */
export function useOpeningLocalAudio(
  engine: Engine,
  choice: Parameters<typeof openingAudio>[1],
): void {
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || engine.localAudio.length === 0) {
      return;
    }
    opened.current = true;
    const index = openingAudio(audioCandidates(engine, choice.item), choice);
    if (index !== null) {
      engine.setAudio(index);
    }
  });
}

/** `engine` and `subs` of `item`, keeping the tracks picked in them for the
 *  next time it opens. */
export function useKeptPicks(
  item: MediaItem,
  { engine, subs }: { engine: Engine; subs: Subtitles },
): { engine: Engine; subs: Subtitles } {
  const queryClient = useQueryClient();
  const keep = (picked: ChosenTracks) => chooseTracks(queryClient, item, picked);
  return {
    engine: {
      ...engine,
      setAudio(index) {
        engine.setAudio(index);
        keep({ audio: markOf(item, audioCandidates(engine, item), index) });
      },
    },
    subs: {
      ...subs,
      pick(index) {
        subs.pick(index);
        keep({ subtitle: index === null ? LANG_OFF : markOf(item, subs.tracks, index) });
      },
    },
  };
}
