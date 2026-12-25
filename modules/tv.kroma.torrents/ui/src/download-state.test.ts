import { describe, expect, it } from 'vitest';
import { aDownload } from './download.fixture';
import { downloadState, percentOf, targetPill } from './download-state';

const LIVE = { progress: 0.8, downBps: 2048, upBps: 512, peers: 4, peersSeen: 9, state: 'seeding' };

describe('downloadState', () => {
  it('reads the live frame over the polled row', () => {
    const state = downloadState(aDownload({ progress: 0.2 }), LIVE);

    expect(state.status).toBe('seeding');
    expect(state.progress).toBe(0.8);
    expect(state.stat.peersSeen).toBe(9);
    expect(state.active).toBe(true);
  });

  it('keeps an imported download imported whatever the engine still says', () => {
    const state = downloadState(aDownload({ status: 'imported', progress: 1 }), LIVE);

    expect(state.status).toBe('imported');
    expect(state.tone).toBe('success');
    expect(state.active).toBe(false);
  });

  it('falls back to the polled figures when no live frame came', () => {
    const state = downloadState(aDownload({ downBps: 1024, peers: 3, peersSeen: 5 }));

    expect(state.stat).toEqual({ downBps: 1024, upBps: 0, peers: 3, peersSeen: 5 });
    expect(state.tone).toBe('accent');
  });

  it('gives a status it does not know the quiet ink', () => {
    expect(downloadState(aDownload({ status: 'checking' })).tone).toBe('text/55');
  });
});

describe('percentOf', () => {
  it('writes a share of one as a whole percentage', () => {
    expect(percentOf(0.456)).toBe('46%');
  });
});

describe('targetPill', () => {
  it('names a whole season', () => {
    expect(targetPill(aDownload({ kind: 'season', season: 3 }))).toBe('S03');
  });

  it('names a run of episodes from the first to the last', () => {
    expect(targetPill(aDownload({ kind: 'episode', season: 1, episodes: [5, 6, 7] }))).toBe(
      'S01E05-E07',
    );
  });

  it('names a lone episode once', () => {
    expect(targetPill(aDownload({ kind: 'episode', season: 1, episodes: [5] }))).toBe('S01E05');
  });

  it('counts from zero when the queue knows neither the season nor the episode', () => {
    expect(targetPill(aDownload({ kind: 'episode' }))).toBe('S00E00');
  });

  it('names nothing for a film', () => {
    expect(targetPill(aDownload())).toBeNull();
  });
});
