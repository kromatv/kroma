import type { TorrentAnalysis } from '@kromatv/module-acquisition/schemas';
import type { GrabTarget } from './grab-target';

type DetectedContent = Pick<GrabTarget, 'kind' | 'season' | 'episode'>;

const written = (value: number | null | undefined) => (value == null ? '' : String(value));

function episodeIn({ files }: TorrentAnalysis): DetectedContent {
  const first = files.find((file) => file.isVideo && file.episode !== null);
  return { kind: 'episode', season: written(first?.season), episode: written(first?.episode) };
}

function packOf([season, ...others]: readonly number[]): DetectedContent {
  return { kind: 'season', season: others.length === 0 ? written(season) : '', episode: '' };
}

/** What a torrent's files say the grab is for, or null when they say nothing,
 *  so the caller keeps what the release name said. */
export function detect(analysis: TorrentAnalysis): DetectedContent | null {
  switch (analysis.kind) {
    case 'episode':
      return episodeIn(analysis);
    case 'season':
    case 'series':
      return packOf(analysis.seasons);
    case 'movie':
      return { kind: 'movie', season: '', episode: '' };
    default:
      return null;
  }
}

/** The indexes to download alone, in order, or null for the whole torrent:
 *  every video is picked, or none is. */
export function onlyFilesOf(
  analysis: TorrentAnalysis | null,
  selected: ReadonlySet<number>,
): number[] | null {
  if (!analysis || selected.size === 0) {
    return null;
  }
  const videos = analysis.files.filter((file) => file.isVideo);
  return selected.size < videos.length ? [...selected].sort((a, b) => a - b) : null;
}
