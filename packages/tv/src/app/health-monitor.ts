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

/** Polls `probe()` on a self-adjusting timer: slowly while online, quickly
 * while offline or while a missed probe waits to be confirmed. Goes offline
 * only after `missesBeforeOffline` (default 1) failed probes in a row. Probes
 * immediately on start; `recheck()` cannot spawn a second parallel loop while
 * one is in flight. */
export function startHealthMonitor(opts: HealthMonitorOptions): HealthMonitor {
  const onlineMs = opts.onlineMs ?? 8000;
  const offlineMs = opts.offlineMs ?? 3000;
  const missesBeforeOffline = opts.missesBeforeOffline ?? 1;
  let online = opts.initialOnline ?? true;
  let misses = 0;
  let stopped = false;
  let inFlight = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const answered = () => {
    misses = 0;
    if (stopped || online) {
      return;
    }
    online = true;
    opts.onChange(true);
    opts.onReconnect?.();
  };

  const missed = () => {
    misses += 1;
    if (stopped || !online || misses < missesBeforeOffline) {
      return;
    }
    online = false;
    opts.onChange(false);
  };

  const schedule = () => {
    if (stopped) {
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        void run();
      },
      online && misses === 0 ? onlineMs : offlineMs,
    );
  };

  async function run(): Promise<void> {
    if (stopped || inFlight) {
      return;
    }
    inFlight = true;
    try {
      if (await opts.probe()) {
        answered();
      } else {
        missed();
      }
    } catch {
      missed();
    } finally {
      inFlight = false;
      schedule();
    }
  }

  void run();

  return {
    recheck: () => {
      if (stopped || inFlight) {
        return;
      }
      clearTimeout(timer);
      void run();
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
