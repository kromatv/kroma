import type { Translate } from '@kromatv/i18n';
import type { PlayerStats } from '#ui/components/organisms/player/types';

type StatEntry = NonNullable<PlayerStats['extra']>[number];

export interface StatGroup {
  title: string;
  rows: StatEntry[];
}

/** The titled blocks, in the order the player first names each. A value that is
 * empty or drawn as a chart is no row, and a block with no row is not there. */
export function statGroups(stats: PlayerStats, charted: ReadonlySet<string>): StatGroup[] {
  const groups = new Map<string, StatGroup>();
  for (const row of stats.extra ?? []) {
    if (row.group && row.value && !charted.has(row.label)) {
      const block = groups.get(row.group) ?? { title: row.group, rows: [] };
      block.rows.push(row);
      groups.set(row.group, block);
    }
  }
  return [...groups.values()];
}

/** The line under the headline: each field and ungrouped row as one phrase,
 * without the empty ones and those drawn as a chart. */
export function summaryPairs(
  stats: PlayerStats,
  t: Translate,
  charted: ReadonlySet<string>,
): string[] {
  const picture = [stats.videoCodec, stats.fps].filter(Boolean).join(' · ');
  const rows = [
    { label: t('stats.resolution'), value: stats.resolution },
    { label: t('stats.video'), value: picture },
    { label: t('stats.audio'), value: stats.audioFormat },
    { label: t('stats.avgBitrate'), value: stats.bitrate },
    { label: t('stats.buffer'), value: stats.buffer },
    { label: t('stats.droppedFrames'), value: stats.dropped },
    ...(stats.extra ?? []).filter((row) => !row.group),
  ];
  return rows
    .filter(({ label, value }) => value && !charted.has(label))
    .map(({ label, value }) => `${label} ${value}`);
}
