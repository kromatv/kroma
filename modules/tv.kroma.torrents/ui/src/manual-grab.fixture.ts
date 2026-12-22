import type { ManualReleaseView } from '@kromatv/module-acquisition/schemas';
import type { InspectedTorrent, MatchCandidateView } from './schemas';

const DUNE_RELEASE: ManualReleaseView = {
  title: 'Dune.2021.1080p.BluRay.x265-GRP',
  guid: 'g1',
  protocol: 'torrent',
  indexerId: 'ix1',
  indexerName: 'YTS',
  downloadUrl: 'magnet:?xt=urn:btih:dune',
  sizeBytes: null,
  seeders: null,
  leechers: null,
  publishedAt: null,
  resolution: null,
  codec: null,
  source: null,
  parsedTitle: 'Dune',
  year: 2021,
  season: null,
  episode: null,
  fullSeason: false,
  detailsUrl: null,
};

/** A film an indexer found, with `overrides` on top. */
export function aRelease(overrides: Partial<ManualReleaseView> = {}): ManualReleaseView {
  return { ...DUNE_RELEASE, ...overrides };
}

const DUNE_CANDIDATE: MatchCandidateView = {
  tmdbId: 438631,
  kind: 'movie',
  title: 'Dune',
  year: 2021,
  overview: null,
  posterUrl: null,
  score: 0.9,
};

/** The film the provider knows, with `overrides` on top. */
export function aCandidate(overrides: Partial<MatchCandidateView> = {}): MatchCandidateView {
  return { ...DUNE_CANDIDATE, ...overrides };
}

/** What a title search answers when it finds `results`. */
export function candidatesOf(results: MatchCandidateView[]) {
  return { query: 'Dune', kind: 'movie', year: null, currentTmdbId: null, pinned: false, results };
}

/** What a `.torrent` of one episode says about itself. */
export const INSPECTED_EPISODE: InspectedTorrent = {
  magnet: 'magnet:?xt=urn:btih:severance',
  infoHash: 'severance',
  releaseTitle: 'Severance.S02E03.1080p',
  sizeBytes: 1024,
  kind: 'episode',
  title: 'Severance',
  year: 2022,
  season: 2,
  episodes: [3, 4],
};
