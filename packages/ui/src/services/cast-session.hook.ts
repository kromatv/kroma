import type { KromaClient } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import {
  type GoogleCastBridge,
  httpReach,
  type LanDiscoveryBridge,
  type WakeReach,
} from '@kromatv/core';
import { useCallback, useMemo } from 'react';
import { useBringBack } from './cast-bring-back.hook';
import type { Cast } from './cast-context';
import { applyCastEvent } from './cast-events';
import { useGoogleCastRoute } from './cast-google-route.hook';
import { useGoogleCast } from './cast-google.hook';
import { type CastHeld, kromaDriven, useCastHeld } from './use-cast-held.hook';
import { useLanCast } from './cast-lan.hook';
import { useCastOrders } from './cast-orders.hook';
import { livePosition } from './cast-position';
import { useCastRemote } from './cast-remote.hook';
import { useCastRoster } from './cast-roster.hook';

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
}

function useKromaTvs(options: Omit<CastSessionOptions, 'googleCast'>) {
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

/** The one cast session of an app: which televisions there are, which one this
 *  device drives, and the orders it sends. Kept up to date by the server's
 *  events, so it renders only when something changed; a view that draws the
 *  playhead counts from the last position by itself. */
export function useCastSession({ googleCast, ...options }: CastSessionOptions): Cast {
  const { client, enabled } = options;
  const { held, orders, heard } = useKromaTvs(options);
  const { activeId, base, error, set } = held;
  const google = useGoogleCast({ bridge: googleCast, client, enabled, onFailure: set.error });
  const { listed, active } = useListed(held, google.receivers);
  const position = useCallback(() => livePosition(active, base), [active, base]);
  const routed = useGoogleCastRoute({
    google,
    pick: { activeId, setActiveId: set.activeId, setError: set.error, release: orders.release },
    kroma: { ...orders, position },
    active,
  });
  const { waking, wakingNeedsPower, pairable } = heard;
  return useMemo(
    () => ({
      ...routed,
      receivers: listed,
      available: listed.length > 0,
      active,
      waking,
      wakingNeedsPower,
      pairable,
      error,
    }),
    [routed, listed, active, waking, wakingNeedsPower, pairable, error],
  );
}
