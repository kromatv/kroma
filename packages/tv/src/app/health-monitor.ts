// Framework-agnostic heartbeat loop behind `useServerHealth`. Kept free of React
// so the state machine (cadence, offline/online edges, reconnect firing, probe
// coalescing) is unit-testable with fake timers see health-monitor.test.ts.

export interface HealthMonitorOptions {
  probe: () => Promise<boolean>;
  onChange: (online: boolean) => void;
  onReconnect?: () => void;
  onlineMs?: number;
  offlineMs?: number;
  initialOnline?: boolean;
  missesBeforeOffline?: number;
}

export interface HealthMonitor {
  recheck: () => void;
  stop: () => void;
}

interface Reachability {
  answered: () => void;
  missed: () => void;
  settled: () => boolean;
}

function reachability(opts: HealthMonitorOptions): Reachability {
  const missesBeforeOffline = opts.missesBeforeOffline ?? 1;
  let online = opts.initialOnline ?? true;
  let misses = 0;
  return {
    answered: () => {
      misses = 0;
      if (online) {
        return;
      }
      online = true;
      opts.onChange(true);
      opts.onReconnect?.();
    },
    missed: () => {
      misses += 1;
      if (!online || misses < missesBeforeOffline) {
        return;
      }
      online = false;
      opts.onChange(false);
    },
    settled: () => online && misses === 0,
  };
}

async function ask(probe: () => Promise<boolean>): Promise<boolean> {
  try {
    return await probe();
  } catch {
    return false;
  }
}

/** Polls `probe()` on a self-adjusting timer: slowly while online, quickly
 * while offline or while a missed probe waits to be confirmed. Goes offline
 * only after `missesBeforeOffline` (default 1) failed probes in a row. Probes
 * immediately on start; `recheck()` cannot spawn a second parallel loop while
 * one is in flight. */
export function startHealthMonitor(opts: HealthMonitorOptions): HealthMonitor {
  const onlineMs = opts.onlineMs ?? 8000;
  const offlineMs = opts.offlineMs ?? 3000;
  const reach = reachability(opts);
  let stopped = false;
  let inFlight = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function run(): Promise<void> {
    if (stopped || inFlight) {
      return;
    }
    inFlight = true;
    const up = await ask(opts.probe);
    inFlight = false;
    if (stopped) {
      return;
    }
    if (up) {
      reach.answered();
    } else {
      reach.missed();
    }
    timer = setTimeout(
      () => {
        void run();
      },
      reach.settled() ? onlineMs : offlineMs,
    );
  }

  void run();

  return {
    recheck: () => {
      clearTimeout(timer);
      void run();
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
