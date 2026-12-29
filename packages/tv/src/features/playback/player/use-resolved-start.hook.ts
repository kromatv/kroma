import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { whenAnswered } from '@kromatv/core/react';
import { useEffect, useState } from 'react';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { useOpensAt } from '#tv/shared/playback/player-dock';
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

const pastStart = (sec: number | null) => (sec === 0 ? null : sec);

function useSpots(id: string) {
  const roomSec = usePlayerRoom()?.startSec ?? null;
  const opensAt = useOpensAt();
  const [resolved, setResolved] = useState(() => spotAt(roomSec ?? opensAt, id));
  const [resumed, setResumed] = useState(() => spotAt(roomSec === null ? opensAt : null, id));
  const isKnown = roomSec !== null || resolved?.id === id;
  return { resolved, setResolved, resumed, setResumed, isKnown };
}

export function useResolvedStart(client: KromaClient, item: MediaItem): ResolvedStart {
  // Known before the engine is built: loading at 0 and seeking loads the stream twice. Keyed by
  // id, as it is stale for one render after a swap.
  const { resolved, setResolved, resumed, setResumed, isKnown } = useSpots(item.id);
  useEffect(() => {
    if (!client.hasAuth || isKnown) {
      return undefined;
    }
    const open = (left: number | null) => {
      const spot = { id: item.id, sec: left ?? 0 };
      setResolved(spot);
      setResumed(spot);
    };
    return whenAnswered(whereLeft(client, item, WAITS_MS), open, () => open(null));
  }, [client, item, isKnown, setResolved, setResumed]);

  const setStartSec = (sec: number) => setResolved({ id: item.id, sec });

  return {
    startSec: secOf(resolved, item.id) ?? (client.hasAuth ? null : 0),
    resumedAt: pastStart(secOf(resumed, item.id)),
    setStartSec,
  };
}
