import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { whenAnswered } from '@kromatv/core/react';
import { useEffect, useState } from 'react';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { whereLeft } from '#tv/shared/playback/where-left';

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
    const open = (left: number | null) => {
      const spot = { id: item.id, sec: left ?? 0 };
      setResolved(spot);
      setResumed(spot);
    };
    return whenAnswered(whereLeft(client, item, WAITS_MS), open, () => open(null));
  }, [client, item, heldSec]);

  const setStartSec = (sec: number) => setResolved({ id: item.id, sec });

  const leftAt = secOf(resumed, item.id);
  return {
    startSec: secOf(resolved, item.id) ?? (client.hasAuth ? null : 0),
    resumedAt: leftAt === 0 ? null : leftAt,
    setStartSec,
  };
}
