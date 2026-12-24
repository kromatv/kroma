import { useCallback, useState } from 'react';
import {
  type AudioChoice,
  useAudioChoice,
} from '#web/features/playback/stream/use-audio-choice.hook';
import {
  type EngineChoice,
  useEngineDecision,
} from '#web/features/playback/engine/use-engine-decision.hook';
import { resumeFrom, useResumeAnchor } from '#web/features/playback/stream/use-resume-anchor.hook';
import {
  type StreamProbe,
  useStreamProbe,
} from '#web/features/playback/stream/use-stream-probe.hook';
import type { HeldStart } from '#web/features/playback/engine/video-engine';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

export interface AnchoredStream extends AudioChoice, EngineChoice, StreamProbe {
  anchor: number;
  /** Null until it is known where the viewing opens. */
  bootAnchor: number | null;
  restartAt: (absSec: number) => void;
  /** Opens the stream again, even where it was last opened. */
  reopenAt: (absSec: number) => void;
  /** Names the `<video>` this stream plays in: a new value is a new element. */
  mounted: string;
}

/** What a title plays from: the anchor, the sound, the engine and the server's
 * answer for the three. Moving any of them opens the stream again. */
export function useAnchoredStream(item: MovieView, held?: HeldStart): AnchoredStream {
  const { client, user } = useAuth();
  const { anchor, setAnchor, bootAnchor } = useResumeAnchor(item, client, resumeFrom(held, user));
  const audio = useAudioChoice(item);
  const engine = useEngineDecision(item);
  const { restartAt, reopenAt, openings } = useOpenings(setAnchor);
  const probe = useStreamProbe({
    itemId: item.id,
    decision: engine.decision,
    throughShaka: engine.throughShaka,
    anchor,
    audioIndex: audio.audioIndex,
    booted: bootAnchor !== null,
    openings,
    restartAt,
  });
  return {
    ...audio,
    ...engine,
    ...probe,
    anchor,
    bootAnchor,
    restartAt,
    reopenAt,
    mounted: `${item.id}:${anchor}:${audio.audioIndex}:${openings}`,
  };
}

function useOpenings(setAnchor: (absSec: number) => void) {
  const [openings, setOpenings] = useState(0);
  const restartAt = useCallback((absSec: number) => setAnchor(Math.max(0, absSec)), [setAnchor]);
  const reopenAt = useCallback(
    (absSec: number) => {
      restartAt(absSec);
      setOpenings((count) => count + 1);
    },
    [restartAt],
  );
  return { restartAt, reopenAt, openings };
}
