import { CHART_WINDOW } from '#ui/components/organisms/player/lib/chart-geometry';
import type { PlayerMeter } from '#ui/components/organisms/player/types';

/** Rolling samples per meter key, oldest first. */
export type SampleHistory = ReadonlyMap<string, readonly number[]>;

/** The history with one more sample of each meter, a chart's window at most. A
 * meter the player stopped reporting loses its own. */
export function withSamples(history: SampleHistory, meters: readonly PlayerMeter[]): SampleHistory {
  return new Map(
    meters.map(({ key, value }) => {
      const sample = Number.isFinite(value) ? value : 0;
      return [key, [...(history.get(key) ?? []), sample].slice(-CHART_WINDOW)];
    }),
  );
}

export interface ChartGroup {
  id: string;
  meters: PlayerMeter[];
  /** The palette slot of its first series, so no two charts share a colour. */
  slot: number;
}

/** One chart per `chart` id, and one for each meter that names none. */
export function chartGroups(meters: readonly PlayerMeter[]): ChartGroup[] {
  const groups = new Map<string, ChartGroup>();
  for (const [slot, meter] of meters.entries()) {
    const id = meter.chart ?? `@${meter.key}`;
    const group = groups.get(id);
    if (group) {
      group.meters.push(meter);
    } else {
      groups.set(id, { id, meters: [meter], slot });
    }
  }
  return [...groups.values()];
}
