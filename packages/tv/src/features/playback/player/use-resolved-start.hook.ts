import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';
import { useEffect, useState } from 'react';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';

export interface ResolvedStart {
  startSec: number | null;
  resumedAt: number | null;
  setStartSec: (sec: number) => void;
}

interface Spot {
  id: string;
  sec: number;
}

const WAITS_MS = 4000;

const spotAt = (sec: number | null, id: string): Spot | null => (sec === null ? null : { id, sec });

const secOf = (spot: Spot | null, id: string) => (spot?.id === id ? spot.sec : null);

// A stalled read must not block playback.
function askWhereLeft(
  client: KromaClient,
  { id, durationMs }: MediaItem,
  settle: (sec: number) => void,
): () => void {
  let done = false;
  const once = (sec: number) => {
    if (!done) {
      done = true;
      settle(sec);
    }
  };
  const timer = setTimeout(() => once(0), WAITS_MS);
  client.playback
    .itemProgress(id)
    .then((progress) => once(resumeSeconds(progress, durationMs)))
    .catch(() => once(0));
  return () => {
    done = true;
    clearTimeout(timer);
  };
}

export function useResolvedStart(client: KromaClient, item: MediaItem): ResolvedStart {
  // Known before the engine is built: loading at 0 and seeking loads the stream twice. Keyed by
  // id, as it is stale for one render after a swap.
  const heldSec = usePlayerRoom()?.startSec ?? null;
  const [resolved, setResolved] = useState(() => spotAt(heldSec, item.id));
  const [resumed, setResumed] = useState<Spot | null>(null);
  useEffect(() => {
    if (!client.hasAuth || heldSec !== null) {
      return undefined;
    }
    return askWhereLeft(client, item, (sec) => {
      setResolved({ id: item.id, sec });
      setResumed({ id: item.id, sec });
    });
  }, [client, item, heldSec]);

  const setStartSec = (sec: number) => setResolved({ id: item.id, sec });

  const leftAt = secOf(resumed, item.id);
  return {
    startSec: secOf(resolved, item.id) ?? (client.hasAuth ? null : 0),
    resumedAt: leftAt === 0 ? null : leftAt,
    setStartSec,
  };
}
