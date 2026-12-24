// @vitest-environment jsdom

import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DownloadStats } from './downloads-stats.component';
import { measure, mount } from './module-stage.fixture';
import type { DownloadStatsView, SpeedSample } from './schemas';

const IDLE: DownloadStatsView = {
  downBps: 0,
  upBps: 0,
  peers: 0,
  active: 0,
  byStatus: {},
  totalDownloadedBytes: 0,
  totalUploadedBytes: 0,
  history: [],
};

const TILES = ['down', 'up', 'active', 'peers'] as const;

function aSample(index: number, values: Partial<SpeedSample> = {}): SpeedSample {
  return { atMs: index, downBps: 0, upBps: 0, active: 0, peers: 0, ...values };
}

function stats(over: Partial<DownloadStatsView> = {}) {
  const host = mount(<DownloadStats stats={{ ...IDLE, ...over }} />);
  measure();
  return host;
}

function heightsOf(tile: (typeof TILES)[number]): number[] {
  const trace = document.querySelectorAll('path[fill="none"]')[TILES.indexOf(tile)];
  const points = trace?.getAttribute('d')?.match(/[ML][^MLC]+/g) ?? [];
  return points.map((point) => Number(point.split(' ')[1]));
}

afterEach(cleanup);

describe('the headline numbers of the queue', () => {
  it('says how fast it goes, how many run and how many peers answer', () => {
    stats({ downBps: 1_500_000, upBps: 3_000_000, active: 3, peers: 41 });

    expect(screen.getByText('format.size.megabytes {"size":"1.4"}/s')).toBeTruthy();
    expect(screen.getByText('format.size.megabytes {"size":"2.9"}/s')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('41')).toBeTruthy();
  });

  it('counts what waits in the queue and what is paused as waiting', () => {
    stats({ byStatus: { queued: 2, paused: 3, downloading: 9 } });

    expect(screen.getByText('downloads.waiting {"count":"5"}')).toBeTruthy();
  });

  it('gives the share ratio once something was downloaded', () => {
    stats({ totalDownloadedBytes: 1_000, totalUploadedBytes: 1_500 });

    expect(screen.getByText(/downloads\.totalUpRatio.*"ratio":"1\.50"/)).toBeTruthy();
  });

  it('gives no ratio while nothing was', () => {
    stats({ totalUploadedBytes: 1_500 });

    expect(screen.getByText(/downloads\.totalUp /)).toBeTruthy();
    expect(screen.queryByText(/downloads\.totalUpRatio/)).toBeNull();
  });

  it('follows the live frames', () => {
    const host = stats();

    act(() => host.emit('downloads.stats', { downBps: 0, upBps: 0, active: 7, peers: 8 }));

    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });
});

describe('the trace under each number', () => {
  it('leaves room above its peak, and keeps zero off the edge', () => {
    stats({ history: [aSample(1), aSample(2, { active: 10, peers: 100 })] });

    expect(heightsOf('active')).toEqual([25, expect.closeTo(3.26, 1)]);
    expect(heightsOf('peers')).toEqual([25, expect.closeTo(3.26, 1)]);
  });

  it('stays low while next to nothing moves', () => {
    stats({ history: [aSample(1), aSample(2, { active: 1, peers: 2 })] });

    expect(heightsOf('active')).toEqual([25, 18.8]);
    expect(heightsOf('peers')).toEqual([25, 12.5]);
  });

  it('draws the last samples only', () => {
    stats({ history: Array.from({ length: 50 }, (_, index) => aSample(index)) });

    expect(heightsOf('active')).toHaveLength(36);
  });
});
