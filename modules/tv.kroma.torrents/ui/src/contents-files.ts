import type { TorrentFileView } from '@kromatv/module-acquisition/schemas';

/** Selectable rows. Omit the whole thing for a read-only view. */
export interface ContentsSelection {
  selected: ReadonlySet<number>;
  onSelectedChange: (next: Set<number>) => void;
}

export type ContentsGroupKind = 'season' | 'film' | 'extras';

export interface ContentsGroup {
  key: string;
  kind: ContentsGroupKind;
  season: number | null;
  files: TorrentFileView[];
}

export const bytesOf = (files: readonly TorrentFileView[]) =>
  files.reduce((sum, file) => sum + file.sizeBytes, 0);

/** The last part of a path inside the torrent. */
export const fileNameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** The files a selection takes, or every one of them where nothing is chosen. */
export function pickedOf(
  selection: ContentsSelection | undefined,
  files: readonly TorrentFileView[],
): readonly TorrentFileView[] {
  return selection ? files.filter((file) => selection.selected.has(file.index)) : files;
}

type EpisodeFile = TorrentFileView & { episode: number };

const isEpisode = (file: TorrentFileView): file is EpisodeFile =>
  file.isVideo && file.episode !== null;

function seasonsOf(files: readonly TorrentFileView[]): ContentsGroup[] {
  const bySeason = new Map<number, EpisodeFile[]>();
  for (const file of files.filter(isEpisode)) {
    const season = file.season ?? 0;
    bySeason.set(season, [...(bySeason.get(season) ?? []), file]);
  }
  return [...bySeason]
    .sort(([a], [b]) => a - b)
    .map(([season, episodes]) => ({
      key: `s${season}`,
      kind: 'season',
      season,
      files: [...episodes].sort((a, b) => a.episode - b.episode),
    }));
}

function groupOf(kind: 'film' | 'extras', files: TorrentFileView[]): ContentsGroup[] {
  return files.length > 0 ? [{ key: kind, kind, season: null, files }] : [];
}

/**
 * Episodes by season, then the video with no episode (a film), then everything
 * that is not video at all. Sorted, because a torrent's own order is arbitrary.
 */
export function groupContents(files: readonly TorrentFileView[]): ContentsGroup[] {
  const film = files.filter((file) => file.isVideo && !isEpisode(file));
  const extras = files.filter((file) => !file.isVideo);
  return [...seasonsOf(files), ...groupOf('film', film), ...groupOf('extras', extras)];
}

/** A heading unless the whole torrent is one file, and a grand total only once
 *  two groups of VIDEO have to be added up: an `.nfo` beside a season totals to
 *  the season's own figure. */
export function contentsLayout(groups: readonly ContentsGroup[]): {
  showHeadings: boolean;
  showTotal: boolean;
} {
  const only = groups.length === 1 ? groups[0] : undefined;
  return {
    showHeadings: only?.files.length !== 1,
    showTotal: groups.filter((group) => group.kind !== 'extras').length > 1,
  };
}

export function withFilesSelected(
  selected: ReadonlySet<number>,
  files: readonly TorrentFileView[],
  { include }: { include: boolean },
): Set<number> {
  const next = new Set(selected);
  for (const file of files) {
    if (include) {
      next.add(file.index);
    } else {
      next.delete(file.index);
    }
  }
  return next;
}
