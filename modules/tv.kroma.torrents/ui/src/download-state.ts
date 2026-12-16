import type { ColorValue } from '@kromatv/ui/kit';
import type { DownloadView } from './schemas';

/** Live per-download overlay fed by `download.progress` WS frames. */
export interface LiveDl {
  progress: number;
  downBps: number;
  upBps: number;
  peers: number;
  peersSeen: number;
  state: string;
}

/** The swarm figures a row shows, live or polled. */
export interface LiveStat {
  downBps: number;
  upBps: number;
  peers: number;
  peersSeen: number;
}

/** What one download is doing now: the live frame where there is one, the
 *  polled row where there is not. */
export interface DownloadState {
  status: string;
  progress: number;
  stat: LiveStat;
  tone: ColorValue;
  active: boolean;
}

const STATUS_TONE: Record<string, ColorValue> = {
  queued: 'text/55',
  downloading: 'accent',
  seeding: 'success',
  completed: 'success',
  imported: 'success',
  paused: 'text/55',
  failed: 'danger',
  removed: 'text/40',
};

const ACTIVE = new Set(['downloading', 'queued', 'seeding']);

function polledStat(dl: DownloadView): LiveStat {
  return { downBps: dl.downBps, upBps: dl.upBps, peers: dl.peers, peersSeen: dl.peersSeen };
}

function statusOf(dl: DownloadView, live: LiveDl | undefined): string {
  return live?.state && dl.status !== 'imported' ? live.state : dl.status;
}

/** The state a row draws. An imported download keeps its own status whatever
 *  the engine still reports, and the polled figures stand in when no live
 *  frame reached the page. */
export function downloadState(dl: DownloadView, live?: LiveDl): DownloadState {
  const status = statusOf(dl, live);
  return {
    status,
    progress: live?.progress ?? dl.progress,
    stat: live ?? polledStat(dl),
    tone: STATUS_TONE[status] ?? 'text/55',
    active: ACTIVE.has(status),
  };
}

/** A share of one as a whole percentage, the way every row writes it. */
export function percentOf(progress: number): string {
  return `${Math.round(progress * 100)}%`;
}

function twoDigits(n: number): string {
  return String(n).padStart(2, '0');
}

function episodeSpan(season: string, episodes: readonly number[]): string {
  const first = episodes[0] ?? 0;
  const last = episodes[episodes.length - 1] ?? first;
  const from = `S${season}E${twoDigits(first)}`;
  return last > first ? `${from}-E${twoDigits(last)}` : from;
}

/** The season or episodes a download covers, `S01E05-E07`, or null for a film. */
export function targetPill(dl: DownloadView): string | null {
  const season = twoDigits(dl.season ?? 0);
  if (dl.kind === 'season') {
    return `S${season}`;
  }
  if (dl.kind === 'episode') {
    return episodeSpan(season, dl.episodes ?? []);
  }
  return null;
}
