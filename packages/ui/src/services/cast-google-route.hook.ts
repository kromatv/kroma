import type { DeviceId } from '@kromatv/client';
import type { CastCommand, CastReceiver } from '@kromatv/client/cast';
import type { ItemId } from '@kromatv/client/media';
import { isGoogleCastRowId } from '@kromatv/core';
import { useMemo, useState } from 'react';
import type { CastFailure } from './cast-context';
import type { GoogleCast } from './cast-google.hook';

type PlayOn = (
  receiverId: DeviceId,
  itemId: ItemId,
  startMs?: number,
) => Promise<CastFailure | null>;
type Send = (command: CastCommand) => Promise<CastFailure | null>;
type Select = (receiverId: DeviceId | null) => void;

/** What a provider offers its screens for a set of receivers. */
export interface CastCalls {
  position: () => number;
  playOn: PlayOn;
  send: Send;
  select: Select;
}

/** The provider's own state, for what follows a Google Cast device being
 *  picked, driven or let go. */
export interface CastPick {
  activeId: DeviceId | null;
  setActiveId: (receiverId: DeviceId | null) => void;
  setError: (failure: CastFailure | null) => void;
  release: () => void;
}

interface RouteInput {
  google: GoogleCast;
  pick: CastPick;
  kroma: CastCalls;
  active: CastReceiver | null;
}

type GoogleCalls = Pick<GoogleCast, 'position' | 'connect' | 'playOn' | 'send'>;

interface Route {
  google: GoogleCalls;
  pick: Omit<CastPick, 'activeId'>;
}

function shownError(failure: CastFailure | null): CastFailure | null {
  return failure === 'cast.notChosen' ? null : failure;
}

function drive({ pick }: Route, receiverId: DeviceId): void {
  pick.release();
  pick.setActiveId(receiverId);
}

function playOnEither(route: Route, kroma: PlayOn): PlayOn {
  return async (receiverId, itemId, startMs = 0) => {
    if (!isGoogleCastRowId(receiverId)) {
      return kroma(receiverId, itemId, startMs);
    }
    const failure = await route.google.playOn(receiverId, itemId, startMs);
    route.pick.setError(shownError(failure));
    if (!failure) {
      drive(route, receiverId);
    }
    return failure;
  };
}

function sendEither(route: Route, activeId: DeviceId | null, kroma: Send): Send {
  if (!activeId || !isGoogleCastRowId(activeId)) {
    return kroma;
  }
  return async (command) => {
    const failure = await route.google.send(command);
    route.pick.setError(failure);
    return failure;
  };
}

function selectEither(route: Route, kroma: Select): Select {
  return (receiverId) => {
    if (!receiverId || !isGoogleCastRowId(receiverId)) {
      kroma(receiverId);
      return;
    }
    void route.google.connect(receiverId).then((open) => {
      if (open) {
        route.pick.setError(null);
        drive(route, receiverId);
      }
    });
  };
}

function positionEither(
  route: Route,
  active: CastReceiver | null,
  kroma: () => number,
): () => number {
  return active && isGoogleCastRowId(active.id) ? route.google.position : kroma;
}

function useForgetClosed(connected: DeviceId | null, pick: CastPick): void {
  const [was, setWas] = useState(connected);
  if (was !== connected) {
    setWas(connected);
    if (was && pick.activeId === was) {
      pick.setActiveId(null);
    }
  }
}

function useRoute(google: GoogleCast, pick: CastPick): Route {
  useForgetClosed(google.connected, pick);
  const { position, connect, playOn, send } = google;
  const { setActiveId, setError, release } = pick;
  return useMemo(
    () => ({
      google: { position, connect, playOn, send },
      pick: { setActiveId, setError, release },
    }),
    [position, connect, playOn, send, setActiveId, setError, release],
  );
}

/** The provider's calls with every Google Cast row sent to the session and
 *  every other row to the KROMA TVs, and the selection dropped once the TV's
 *  session closes. A call keeps its identity while the rows move. */
export function useGoogleCastRoute({ google, pick, kroma, active }: RouteInput): CastCalls {
  const route = useRoute(google, pick);
  const routedPosition = useMemo(
    () => positionEither(route, active, kroma.position),
    [route, active, kroma.position],
  );
  const routedPlayOn = useMemo(() => playOnEither(route, kroma.playOn), [route, kroma.playOn]);
  const routedSend = useMemo(
    () => sendEither(route, pick.activeId, kroma.send),
    [route, pick.activeId, kroma.send],
  );
  const routedSelect = useMemo(() => selectEither(route, kroma.select), [route, kroma.select]);
  return useMemo(
    () => ({
      position: routedPosition,
      playOn: routedPlayOn,
      send: routedSend,
      select: routedSelect,
    }),
    [routedPosition, routedPlayOn, routedSend, routedSelect],
  );
}
