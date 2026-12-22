import { IndexerId, ScoredReleaseView } from '@kromatv/client/requests';
import { ManualReleaseView } from './schemas';

/** A release the profile accepted at 10 points, one episode, unless `fields`
 *  says otherwise. */
export function scoredRelease(fields: Partial<ScoredReleaseView> = {}): ScoredReleaseView {
  return ScoredReleaseView.parse({
    title: 'Shogun.S01E01.1080p.WEB-DL',
    guid: 'g1',
    protocol: 'torrent',
    indexerId: IndexerId.parse('i1'),
    indexerName: 'Prowl',
    sizeBytes: null,
    seeders: null,
    leechers: null,
    publishedAt: null,
    target: 'episode',
    season: 1,
    episodes: [1],
    score: 10,
    breakdown: [],
    rejected: null,
    grabbable: true,
    upgrade: false,
    detailsUrl: null,
    ...fields,
  });
}

/** One film a free search found, with a link to download it, unless `fields`
 *  says otherwise. */
export function manualRelease(fields: Partial<ManualReleaseView> = {}): ManualReleaseView {
  return ManualReleaseView.parse({
    title: 'Heat.1995.1080p.BluRay',
    guid: 'g1',
    protocol: 'torrent',
    indexerId: 'i1',
    indexerName: 'Prowl',
    downloadUrl: 'https://indexer.test/heat.torrent',
    sizeBytes: null,
    seeders: null,
    leechers: null,
    publishedAt: null,
    resolution: null,
    codec: null,
    source: null,
    parsedTitle: 'Heat',
    year: 1995,
    season: null,
    episode: null,
    fullSeason: false,
    detailsUrl: null,
    ...fields,
  });
}
