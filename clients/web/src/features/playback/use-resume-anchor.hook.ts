import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import { resumeSeconds } from '@kromatv/core';
import { useEffect, useState } from 'react';
import type { HeldStart } from '#web/features/playback/video-engine';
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

/** Where a viewing for `user` opens: their progress, unless it is held. */
export function resumeFrom(held: HeldStart | undefined, user: { id: UserId } | null): ResumeFrom {
  if (held) {
    return { viewer: null, startSec: held.atSec };
  }
  return { viewer: user ? user.id : null, startSec: 0 };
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
  const [resolved, setResolved] = useState<{
    id: MovieView['id'];
    viewer: UserId;
    value: number;
  } | null>(null);
  const [seen, setSeen] = useState({ id: item.id, viewer });
  if (seen.id !== item.id || seen.viewer !== viewer) {
    setSeen({ id: item.id, viewer });
    if (!viewer) {
      setAnchor(startSec);
    }
  }
  const resolvedHere =
    resolved?.id === item.id && resolved.viewer === viewer ? resolved.value : null;
  const bootAnchor = viewer ? resolvedHere : startSec;
  useEffect(() => {
    if (!viewer) {
      return undefined;
    }
    let cancelled = false;
    client.playback
      .itemProgress(item.id)
      .then((p) => {
        if (cancelled) {
          return;
        }
        const resume = resumeSeconds(p, item.durationMs);
        setAnchor(resume);
        setResolved({ id: item.id, viewer, value: resume });
      })
      .catch(() => {
        if (!cancelled) {
          setAnchor(0);
          setResolved({ id: item.id, viewer, value: 0 });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, viewer, item.id, item.durationMs]);

  return { anchor, setAnchor, bootAnchor };
}
