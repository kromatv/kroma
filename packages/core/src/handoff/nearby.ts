// A television both heard and listed is one row. The server's row says what it is, and the heard
// one adds its proof.

import type { DiscoveredTv, TvDiscoverySource } from './sources';

export interface NearbyWatchOptions {
  /** Every way this device has of finding TVs. An empty list is a device that
   * cannot look, and reports nothing rather than failing. */
  sources: TvDiscoverySource[];
  onRows: (rows: DiscoveredTv[]) => void;
}

// A handle travels in the clear, so any device can publish it again under another name: a heard
// copy adds only its proof, and never takes over a handle.
function combine(seen: DiscoveredTv, row: DiscoveredTv): DiscoveredTv {
  if (seen.via === row.via) {
    return seen;
  }
  const listed = seen.via === 'server' ? seen : row;
  const heard = seen.via === 'server' ? row : seen;
  return { ...listed, via: 'lan', proof: heard.proof };
}

function merge(views: Map<string, DiscoveredTv[]>): DiscoveredTv[] {
  const byHandle = new Map<string, DiscoveredTv>();
  for (const rows of views.values()) {
    for (const row of rows) {
      const seen = byHandle.get(row.handle);
      byHandle.set(row.handle, seen ? combine(seen, row) : row);
    }
  }
  // Stable, or the list would move under a thumb.
  return [...byHandle.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.handle.localeCompare(b.handle),
  );
}

/**
 * Watch every source at once and report one merged list. Returns the stop
 * function, which stops all of them.
 *
 * Each source reports its whole view, never a delta, so a source going quiet
 * leaves its last view standing rather than blanking the list. That is
 * deliberate: a dropped poll is not a TV that went away, and a list that
 * flickers empty is worse than one a few seconds stale.
 */
export function watchNearbyTvs(opts: NearbyWatchOptions): () => void {
  const { sources, onRows } = opts;
  const views = new Map<string, DiscoveredTv[]>();
  let stopped = false;

  const stops = sources.map((source) =>
    source.start((rows) => {
      if (stopped) {
        return;
      }
      views.set(source.id, rows);
      onRows(merge(views));
    }),
  );

  return () => {
    stopped = true;
    for (const stop of stops) {
      stop();
    }
  };
}
