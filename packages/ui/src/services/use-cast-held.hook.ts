import type { DeviceId, KromaClient } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import { isGoogleCastRowId } from '@kromatv/core';
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Cast } from './cast-context';
import type { PositionBase } from './cast-position';

/** The setters of what a sender holds, the same for its whole life. */
export interface CastSetters {
  receivers: Dispatch<SetStateAction<CastReceiver[]>>;
  activeId: Dispatch<SetStateAction<DeviceId | null>>;
  error: Dispatch<SetStateAction<Cast['error']>>;
  base: Dispatch<SetStateAction<PositionBase | null>>;
}

interface Latest {
  receivers: CastReceiver[];
  activeId: DeviceId | null;
}

/** What a sender holds: the KROMA TVs the server lists, the one it drives, where
 *  that one's playhead was, and the last failure. */
export interface CastHeld extends Latest {
  error: Cast['error'];
  base: PositionBase | null;
  set: CastSetters;
  /** What the last render showed, for a callback that outlives its render. */
  latest: RefObject<Latest>;
}

/** The state of a sender. The list and the selection empty when its session ends. */
export function useCastHeld(session: KromaClient | null): CastHeld {
  const [receivers, setReceivers] = useState<CastReceiver[]>([]);
  const [activeId, setActiveId] = useState<DeviceId | null>(null);
  const [error, setError] = useState<Cast['error']>(null);
  const [base, setBase] = useState<PositionBase | null>(null);
  const live = session !== null;
  const [wasLive, setWasLive] = useState(live);
  if (wasLive !== live) {
    setWasLive(live);
    if (!live) {
      setReceivers([]);
      setActiveId(null);
    }
  }
  const latest = useRef<Latest>({ receivers, activeId });
  useLayoutEffect(() => {
    latest.current = { receivers, activeId };
  });
  const set = useMemo(
    () => ({ receivers: setReceivers, activeId: setActiveId, error: setError, base: setBase }),
    [],
  );
  return { receivers, activeId, error, base, set, latest };
}

/** The selection once `receiverId` is let go: none if it was the one, else unchanged. */
export function lettingGo(receiverId: string): (id: DeviceId | null) => DeviceId | null {
  return (id) => (id === receiverId ? null : id);
}

/** The KROMA TV being driven, or null for a Google Cast device and for none. */
export function kromaDriven({ activeId }: Pick<CastHeld, 'activeId'>): DeviceId | null {
  return activeId === null || isGoogleCastRowId(activeId) ? null : activeId;
}
