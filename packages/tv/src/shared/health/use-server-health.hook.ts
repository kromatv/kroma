import type { KromaClient } from '@kromatv/client';
import { type CompatVerdict, checkCompat, type ServerBuild } from '@kromatv/core';
import { useStableCallback } from '@kromatv/ui/kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CLIENT_BUILD } from '#tv/shared/device/client-build';
import { type HealthMonitor, startHealthMonitor } from '#tv/shared/health/health-monitor';
import { useResetWhenOff } from '#tv/shared/switched-off.hook';

const ONLINE_MS = 8000;
const OFFLINE_MS = 3000;
const MISSES_BEFORE_OFFLINE = 2;
// A dead server never refuses the TCP connection cleanly, so a bare fetch hangs.
const TIMEOUT_MS = 4000;

interface ServerHealth {
  online: boolean;
  recheck: () => void;
  serverVersion: string | null;
  compat: CompatVerdict;
}

async function askBuild(client: KromaClient): Promise<ServerBuild | null> {
  const asking = new AbortController();
  const timeout = setTimeout(() => asking.abort(), TIMEOUT_MS);
  try {
    const { version, minClient } = await client.media.health({ signal: asking.signal });
    return { version, minClient };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

interface Listeners {
  onBuild: (build: ServerBuild) => void;
  onOnline: (online: boolean) => void;
  onReconnect: () => void;
}

function watchServer(client: KromaClient, on: Listeners): HealthMonitor {
  return startHealthMonitor({
    probe: async () => {
      const build = await askBuild(client);
      if (build) {
        on.onBuild(build);
      }
      return build !== null;
    },
    onChange: on.onOnline,
    onReconnect: on.onReconnect,
    onlineMs: ONLINE_MS,
    offlineMs: OFFLINE_MS,
    missesBeforeOffline: MISSES_BEFORE_OFFLINE,
  });
}

const said = (server: ServerBuild | null): Pick<ServerHealth, 'serverVersion' | 'compat'> =>
  server
    ? { serverVersion: server.version, compat: checkCompat(CLIENT_BUILD, server) }
    : { serverVersion: null, compat: 'ok' };

/** Polls the active server's `/api/health` to keep an `online` flag, calling
 * `onReconnect` on every offline→online edge. An unanswered probe is asked
 * again before the flag drops: one slow answer is not an outage. Gated on
 * `enabled` (a live session). */
export function useServerHealth(
  client: KromaClient | null,
  enabled: boolean,
  onReconnect?: () => void,
): ServerHealth {
  const [online, setOnline] = useState(true);
  const [server, setServer] = useState<ServerBuild | null>(null);
  const reconnected = useStableCallback(() => onReconnect?.());
  const monitor = useRef<HealthMonitor | null>(null);
  const watched = enabled ? client : null;

  useResetWhenOff({
    on: watched !== null,
    reset: () => {
      setOnline(true);
      setServer(null);
    },
  });

  useEffect(() => {
    if (!watched) {
      return undefined;
    }
    const started = watchServer(watched, {
      onBuild: setServer,
      onOnline: setOnline,
      onReconnect: reconnected,
    });
    monitor.current = started;
    return () => {
      monitor.current = null;
      started.stop();
    };
  }, [watched, reconnected]);

  const recheck = useCallback(() => monitor.current?.recheck(), []);
  return { online, recheck, ...said(server) };
}
