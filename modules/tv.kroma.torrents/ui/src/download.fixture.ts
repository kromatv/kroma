import { DownloadClientId, type DownloadStatsView, type DownloadView } from './schemas';

const HALFWAY: DownloadView = {
  id: 'd1',
  clientId: DownloadClientId.parse('embedded'),
  clientName: 'Moteur',
  requestId: null,
  kind: 'movie',
  title: 'Dune',
  releaseTitle: 'Rel.d1.mkv',
  season: null,
  episodes: null,
  status: 'downloading',
  progress: 0.5,
  downBps: 0,
  upBps: 0,
  peers: 0,
  peersSeen: 0,
  sizeBytes: null,
  score: null,
  error: null,
  grabbedAt: 1,
  completedAt: null,
  importedAt: null,
  indexerName: null,
  detailsUrl: null,
  infoHash: null,
  posterUrl: null,
  localId: null,
  year: null,
  tmdbId: null,
  matchSource: null,
  lifetimeDownloadedBytes: 0,
  lifetimeUploadedBytes: 0,
  protocol: 'torrent',
};

/** A film halfway through on the built-in engine, with `overrides` on top. */
export function aDownload(overrides: Partial<DownloadView> = {}): DownloadView {
  return { ...HALFWAY, ...overrides };
}

/** What the queue counts while nothing moves. */
export const IDLE: DownloadStatsView = {
  downBps: 0,
  upBps: 0,
  peers: 0,
  active: 0,
  byStatus: {},
  totalDownloadedBytes: 0,
  totalUploadedBytes: 0,
  history: [],
};
