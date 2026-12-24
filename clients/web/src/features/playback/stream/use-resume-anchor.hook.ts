import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import { resumeSeconds } from '@kromatv/core';
import { useEffect, useState } from 'react';
import { openingProgress } from '#web/features/playback/stream/opening-progress';
import type { HeldStart } from '#web/features/playback/engine/video-engine';
import type { MovieView } from '#web/shared/lib/connection/api';

export interface ResumeAnchor {
  anchor: number;
  setAnchor: React.Dispatch<React.SetStateAction<number>>;
  bootAnchor: number | null;
}

/** Who opens a viewing: the account whose progress it resumes, or nobody, and
 * then it opens at `startSec`. */
export interface ResumeFrom {
  viewer: UserId | null;
  startSec: number;
}

interface Opening {
  id: MovieView['id'];
  viewer: UserId | null;
}

interface Resumed extends Opening {
  value: number;
}

/** Where a viewing for `user` opens: their progress, unless it is held. */
export function resumeFrom(held: HeldStart | undefined, user: { id: UserId } | null): ResumeFrom {
  if (held) {
    return { viewer: null, startSec: held.atSec };
  }
  return { viewer: user ? user.id : null, startSec: 0 };
}

function sameOpening(a: Opening, b: Opening): boolean {
  return a.id === b.id && a.viewer === b.viewer;
}

/** Resolves the stored progress into the anchor the HLS master is remuxed from.
 * `bootAnchor` stays `null` until that resolution lands. */
export function useResumeAnchor(
  item: MovieView,
  client: KromaClient,
  { viewer, startSec }: ResumeFrom,
): ResumeAnchor {
  // The HLS master starts at `?t=anchor`; a resume/far/backward seek changes it,
  // remounting the <video>. `bootAnchor === null` means resume hasn't resolved
  // yet, so the source effect waits rather than attaching at 0 and re-anchoring.
  const [anchor, setAnchor] = useState(startSec);
  const [resumed, setResumed] = useState<Resumed | null>(null);
  const opening = { id: item.id, viewer };
  const [seen, setSeen] = useState<Opening>(opening);
  if (!sameOpening(seen, opening)) {
    setSeen(opening);
    if (!viewer) {
      setAnchor(startSec);
    }
  }

  useEffect(() => {
    if (!viewer) {
      return undefined;
    }
    let cancelled = false;
    void openingProgress(client, { itemId: item.id, viewer })
      .then((progress) => resumeSeconds(progress, item.durationMs))
      .catch(() => 0)
      .then((value) => {
        if (!cancelled) {
          setAnchor(value);
          setResumed({ id: item.id, viewer, value });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, viewer, item.id, item.durationMs]);

  if (!viewer) {
    return { anchor, setAnchor, bootAnchor: startSec };
  }
  const known = resumed !== null && sameOpening(resumed, opening);
  return { anchor, setAnchor, bootAnchor: known ? resumed.value : null };
}
