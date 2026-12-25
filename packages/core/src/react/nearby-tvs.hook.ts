import type { KromaClient } from '@kromatv/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DiscoveredTv, GrantResult, LanDiscoveryBridge } from '../handoff';
import { grantRefusal, lanSource, serverSource, watchNearbyTvs } from '../handoff';

export interface NearbyTvsOptions {
  /** Null stands the watcher down: no session yet, or the screen is not up. */
  client: KromaClient | null;
  /** This device's own DNS-SD stack, when it has one. A phone that can browse
   * finds TVs the server could not place beside it, and grants them with the
   * proof it heard rather than an address the server had to reason about. */
  lan?: LanDiscoveryBridge;
}

export interface NearbyTvs {
  /** Every TV this device could find, merged across the ways it looked and
   * sorted by name. Empty when none are waiting, and empty for a caller the
   * server cannot place beside one either. */
  devices: DiscoveredTv[];
  /** The TV a grant is in flight for, or null. */
  connecting: DiscoveredTv | null;
  /**
   * Sign that TV in, and say how it went. A row with `confirmRequired` needs
   * the check string that TV is printing on its own screen; sent without one
   * the server answers `checkRequired` rather than granting, and `checkRetryable`
   * says which refusals leave the beacon standing for another code.
   *
   * The outcome comes back from the call rather than from a piece of state,
   * because two identical refusals in a row are two answers and would be one
   * state change.
   */
  connect: (device: DiscoveredTv, check?: string) => Promise<GrantResult>;
}

const EMPTY_ROWS: DiscoveredTv[] = [];

// A television heard on the network may belong to another server, where its handle means nothing.
function useServerId(client: KromaClient | null): string | null {
  const [known, setKnown] = useState<{ client: KromaClient | null; id: string | null }>({
    client,
    id: null,
  });

  useEffect(() => {
    if (!client) {
      return undefined;
    }
    let cancelled = false;
    client.media
      .health()
      .then((health) => {
        if (!cancelled) {
          setKnown({ client, id: health.instanceId ?? null });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client]);

  return known.client === client ? known.id : null;
}

type SetRows = (change: (rows: DiscoveredTv[]) => DiscoveredTv[]) => void;

function useGrantOnce(client: KromaClient | null, setHeard: SetRows) {
  const [connecting, setConnecting] = useState<DiscoveredTv | null>(null);

  // A second tap would grant twice. A ref, as two taps can land in one render.
  const inFlight = useRef(false);

  const connect = useCallback(
    async (device: DiscoveredTv, check?: string): Promise<GrantResult> => {
      if (!client || inFlight.current) {
        return 'dropped';
      }
      inFlight.current = true;
      setConnecting(device);
      try {
        await client.handoff.grant(device.handle, { proof: device.proof, check });
        // The server has used the beacon up: the television is already signing in.
        setHeard((current) => current.filter((row) => row.handle !== device.handle));
        return 'granted';
      } catch (error) {
        return grantRefusal(error);
      } finally {
        inFlight.current = false;
        setConnecting(null);
      }
    },
    [client, setHeard],
  );

  return { connecting, connect };
}

/** Watch for nearby TVs while the picker is open. */
export function useNearbyTvs(opts: NearbyTvsOptions): NearbyTvs {
  const { client, lan } = opts;
  const [heard, setHeard] = useState<DiscoveredTv[]>([]);
  const { connecting, connect } = useGrantOnce(client, setHeard);
  const ourServer = useServerId(client);

  const sources = useMemo(() => {
    if (!client) {
      return [];
    }
    return lan?.browse ? [serverSource(client), lanSource(lan)] : [serverSource(client)];
  }, [client, lan]);

  useEffect(() => {
    if (sources.length === 0) {
      return undefined;
    }
    return watchNearbyTvs({ sources, onRows: setHeard });
  }, [sources]);
  const rows = sources.length === 0 ? EMPTY_ROWS : heard;

  // Another server's row can only answer "no longer waiting". Filtered here: starting the sources
  // again once our own id is known would empty the list for a moment.
  const devices = rows.filter((row) => !row.server || !ourServer || row.server === ourServer);

  return { devices, connecting, connect };
}
