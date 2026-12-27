import type { KromaClient } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import {
  type GoogleCastBridge,
  httpReach,
  type LanDiscoveryBridge,
  type WakeReach,
} from '@kromatv/core';
import { useCallback, useMemo } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useBringBack } from './cast-bring-back.hook';
import type { Cast, CastFailure } from './cast-context';
import { applyCastEvent } from './cast-events';
import { useGoogleCastRoute } from './cast-google-route.hook';
import { useGoogleCast } from './cast-google.hook';
import { type CastHeld, kromaDriven, useCastHeld } from './use-cast-held.hook';
import { useLanCast } from './cast-lan.hook';
import { type CastMemory, useCastKept, useCastMemory, useKromaTvTakenBack } from './cast-kept.hook';
import { useCastOrders } from './cast-orders.hook';
import { livePosition } from './cast-position';
import { useCastRemote } from './cast-remote.hook';
import { useCastRoster } from './cast-roster.hook';
import { useCastTermination } from './cast-termination.hook';

export interface CastSessionOptions {
  /** Null while a shell is still resolving its session; treated as "not yet". */
  client: KromaClient | null;
  /** Gates everything on being signed in - the roster needs a session. */
  enabled: boolean;
  /** What this device calls itself on the TV's list of remotes ("iPhone",
   * "Chrome"). Shown across the room, so it should be a thing, not a session id. */
  deviceName: string;
  /** What this shell can do to a television on its network when one has to be
   * brought back. Defaults to HTTP alone, which is all a browser has. */
  reach?: WakeReach;
  /** This device's DNS-SD stack, when the shell has one. It makes a television
   * appear the moment it is heard rather than on the next beat, and surfaces
   * the ones with no account at all. */
  lan?: LanDiscoveryBridge;
  /** This device's Google Cast sender, when the shell has one. Its devices are
   * listed after the KROMA TVs and driven through the same calls. */
  googleCast?: GoogleCastBridge;
  /** The signed-in account. An administrator's stop reaches a title on a Google
   * Cast device only when it is given, and so does this device after a restart:
   * it drives again the TV it drove, while that one still plays. */
  userId?: string | null;
  /** Hears that an administrator took a title off a Google Cast device, with
   * what they wrote, `''` for nothing. */
  onStopped?: (message: string) => void;
  /** Hears a title on a Google Cast device pause or leave it, once the server
   * has its position. */
  onRest?: () => void;
}

type KromaTvOptions = Omit<CastSessionOptions, 'googleCast' | 'userId' | 'onStopped' | 'onRest'>;

function useKromaTvs(options: KromaTvOptions) {
  const { client, enabled, deviceName, reach = httpReach, lan } = options;
  const session = enabled ? client : null;
  const held = useCastHeld(session);
  const { set, latest } = held;
  const refresh = useCastRoster(session, held);
  const remote = useCastRemote({
    client: session,
    deviceName,
    driving: () => kromaDriven(latest.current),
    onOpen: refresh,
    onEvent: (event) => applyCastEvent(event, { set, onGone: refresh }, latest.current.activeId),
  });
  const pairable = useLanCast({
    lan,
    enabled: session !== null,
    onUnknownReceiver: refresh,
    knowsReceiver: (id) => latest.current.receivers.some((row) => row.id === id),
  });
  const { waking, needsPower, bringBack } = useBringBack({ client, held, reach, remote });
  const orders = useCastOrders(held.activeId, { client, set, latest, remote, refresh, bringBack });
  return { held, orders, heard: { waking, wakingNeedsPower: needsPower, pairable } };
}

/** Every row with the Google Cast devices last, and the driven one. A KROMA TV
 *  that left the list is no longer driven. */
function useListed({ receivers, activeId, set }: CastHeld, google: CastReceiver[]) {
  const listed = useMemo(
    () => (google.length > 0 ? [...receivers, ...google] : receivers),
    [receivers, google],
  );
  const active = useMemo(
    () => listed.find((row) => row.id === activeId) ?? null,
    [listed, activeId],
  );
  if (activeId && receivers.length > 0 && !active) {
    set.activeId(null);
  }
  return { listed, active };
}

interface GoogleTvsOptions extends CastSessionOptions {
  memory: CastMemory;
  onFailure: (failure: CastFailure) => void;
}

function useGoogleTvs(options: GoogleTvsOptions) {
  const { client, enabled, googleCast: bridge, userId = null, onStopped, onFailure } = options;
  const onRest = useStableCallback(() => options.onRest?.());
  const mine = useStableCallback(() => options.memory.read()?.itemId ?? null);
  const google = useGoogleCast({ bridge, client, enabled, onFailure, onRest, mine });
  useCastTermination({ client, userId, google, onStopped });
  return google;
}

/** The one cast session of an app: which televisions there are, which one this
 *  device drives, and the orders it sends. Kept up to date by the server's
 *  events, so it renders only when something changed; a view that draws the
 *  playhead counts from the last position by itself. */
export function useCastSession(options: CastSessionOptions): Cast {
  const { held, orders, heard } = useKromaTvs(options);
  const { activeId, base, error, set } = held;
  const memory = useCastMemory(options.userId ?? null);
  const google = useGoogleTvs({ ...options, memory, onFailure: set.error });
  useKromaTvTakenBack(memory, { receivers: held.receivers, activeId, select: orders.select });
  useCastKept(memory, { receiverId: activeId, itemId: google.title });
  const { listed, active } = useListed(held, google.receivers);
  const position = useCallback(() => livePosition(active, base), [active, base]);
  const routed = useGoogleCastRoute({
    google,
    pick: { activeId, setActiveId: set.activeId, setError: set.error, release: orders.release },
    kroma: { ...orders, position },
    active,
  });
  const { waking, wakingNeedsPower, pairable } = heard;
  return {
    ...routed,
    receivers: listed,
    available: listed.length > 0,
    active,
    waking,
    wakingNeedsPower,
    pairable,
    error,
  };
}
