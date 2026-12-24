export interface CpuProfileNode {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number };
  hitCount?: number;
  children?: number[];
}
export interface CpuProfile {
  nodes: CpuProfileNode[];
  startTime: number;
  endTime: number;
  samples?: number[];
  timeDeltas?: number[];
}

export interface TimeWindow {
  start: number;
  end: number;
}

interface Sample {
  id: number;
  at: number;
  ms: number;
}

// `timeDeltas` are gaps BETWEEN samples, so walking them also reconstructs each
// sample's timestamp, which is what lets a window select part of the run.
function timedSamples({ startTime, samples = [], timeDeltas = [] }: CpuProfile): Sample[] {
  let at = startTime;
  return samples.map((id, i) => {
    const delta = timeDeltas[i] ?? 0;
    at += delta;
    return { id, at, ms: Math.max(0, delta / 1000) };
  });
}

function totals<Key>(spans: Iterable<readonly [Key, number]>): Map<Key, number> {
  const sums = new Map<Key, number>();
  for (const [key, ms] of spans) {
    sums.set(key, (sums.get(key) ?? 0) + ms);
  }
  return sums;
}

function labelOf({ functionName, url, lineNumber }: CpuProfileNode['callFrame']): string {
  const name = functionName || '(anonymous)';
  const script = url.split('/').pop();
  return script ? `${name}  ${script}:${lineNumber + 1}` : name;
}

function measuredMs(profile: CpuProfile, counted: readonly Sample[], windowed: TimeWindow | null) {
  return windowed
    ? Math.max(
        1,
        counted.reduce((sum, { ms }) => sum + ms, 0),
      )
    : Math.max(1, profile.endTime - profile.startTime) / 1000;
}

/** Self time per function, the Performance panel's "Bottom-Up" view, over the
 * whole run or one window of it. Frames are merged by name and script, so the
 * same function called from ten places reads as one line. */
export function bottomUp(
  profile: CpuProfile,
  window: TimeWindow | null = null,
): { label: string; ms: number; pct: number }[] {
  const samples = timedSamples(profile).filter(
    ({ at }) => !window || (at >= window.start && at <= window.end),
  );
  const total = measuredMs(profile, samples, window);
  const labels = new Map(profile.nodes.map((node) => [node.id, labelOf(node.callFrame)]));
  const self = totals(samples.map(({ id, ms }) => [id, ms]));
  const merged = totals(
    [...self].flatMap(([id, ms]) => {
      const label = labels.get(id);
      return label === undefined ? [] : [[label, ms] as const];
    }),
  );
  return [...merged]
    .map(([label, ms]) => ({
      label,
      ms: Math.round(ms),
      pct: Math.round((ms / total) * 1000) / 10,
    }))
    .sort((a, b) => b.ms - a.ms);
}
