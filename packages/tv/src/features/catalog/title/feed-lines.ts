import type { MediaItem, Season } from '@kromatv/client/media';

/** One line of the episodes of a series: the name of a season, or an episode of it. */
export interface FeedLine {
  key: string;
  season: Season;
  episode: MediaItem | null;
}

/** The seasons with an episode to show. */
export const heldSeasons = (seasons: readonly Season[]) =>
  seasons.filter(({ episodes }) => episodes.length > 0);

/** The episodes of every season one under the other, each season under its name when there are
 *  several. */
export function feedLines(seasons: readonly Season[]): FeedLine[] {
  const held = heldSeasons(seasons);
  const lines: FeedLine[] = [];
  for (const season of held) {
    if (held.length > 1) {
      lines.push({ key: `season:${season.number}`, season, episode: null });
    }
    lines.push(...season.episodes.map((episode) => ({ key: episode.id, season, episode })));
  }
  return lines;
}

const firstOf = (lines: readonly FeedLine[], isIt: (line: FeedLine) => boolean) =>
  lines.findIndex((line) => line.episode !== null && isIt(line));

/** The line `key` names, or the first episode for one that is not there. */
export function lineAt(lines: readonly FeedLine[], key: string | undefined): number {
  const named = firstOf(lines, (line) => line.key === key);
  return named === -1
    ? Math.max(
        0,
        firstOf(lines, () => true),
      )
    : named;
}

/** The line at `settled`, or the one at `at` when the first is a season's name or is gone. */
export function tellingLine(lines: readonly FeedLine[], settled: number, at: number) {
  const line = lines[settled]?.episode ? lines[settled] : lines[at];
  return { season: lines[at]?.season ?? null, episode: line?.episode ?? null };
}

/** The key of the first episode of season `number`. */
export const openingOf = (lines: readonly FeedLine[], number: number): string | undefined =>
  lines[firstOf(lines, ({ season }) => season.number === number)]?.key;
