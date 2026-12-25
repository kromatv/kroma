import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { ProgressEntry } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';
import { useEffect, useState } from 'react';
import {
  askOpeningProgress,
  renewOpeningProgress,
  type Viewing,
} from '#web/features/playback/stream/opening-progress';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const RENEWED_EVERY_MS = 45_000;

type Settle = (progress: ProgressEntry | null) => void;

const nothing = () => undefined;

function keepAsking(client: KromaClient, viewing: Viewing, settle: Settle): () => void {
  const renew = () => {
    if (!document.hidden) {
      void renewOpeningProgress(client, viewing).then(settle, nothing);
    }
  };
  void askOpeningProgress(client, viewing).then(settle, nothing);
  const timer = setInterval(renew, RENEWED_EVERY_MS);
  document.addEventListener('visibilitychange', renew);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', renew);
  };
}

/** The second `viewer` left `item` at, kept up to date while its page is read so
 * that Play has it at hand, or `null` until it is known. */
export function usePlaceLeft(item: MovieView, viewer: UserId | undefined): number | null {
  const { client } = useWebRuntime();
  const [place, setPlace] = useState<number | null>(null);

  useEffect(() => {
    if (!viewer) {
      return undefined;
    }
    return keepAsking(client, { itemId: item.id, viewer }, (progress) =>
      setPlace(resumeSeconds(progress, item.durationMs)),
    );
  }, [client, viewer, item.id, item.durationMs]);

  return place;
}
