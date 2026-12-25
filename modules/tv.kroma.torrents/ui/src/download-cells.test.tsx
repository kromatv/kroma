// @vitest-environment jsdom

import { echoT } from '@kromatv/module-sdk/testing';
import { cleanup, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aDownload } from './download.fixture';
import { RowProgressCell, RowSpeedCell, RowTitleCell } from './download-cells.component';
import { open, pressOn } from './module-stage.fixture';
import type { DownloadView } from './schemas';

const MOVING = { downBps: 2048, upBps: 1024, peers: 3, peersSeen: 8 };

const size = (unit: string, of: number) => echoT(`format.size.${unit}`, { size: String(of) });
const kilobytes = (of: number) => size('kilobytes', of);

const speed = (over: Partial<DownloadView>, { active = false, stat = MOVING } = {}) =>
  open(<RowSpeedCell dl={aDownload(over)} active={active} stat={stat} />);

const shown = () => document.body.textContent;

afterEach(cleanup);

describe('the title of a download', () => {
  it('names its release, where it was found and opens the page of the tracker', async () => {
    const opened = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const found = { indexerName: 'Tracker', detailsUrl: 'https://tracker.test/1', tmdbId: 1 };

    await open(<RowTitleCell dl={aDownload(found)} />);

    expect(screen.getByText('Rel.d1.mkv')).toBeTruthy();
    expect(screen.getByText('· Tracker')).toBeTruthy();
    expect(screen.queryByText('downloads.unlinked')).toBeNull();
    await pressOn(screen.getByRole('link', { name: 'downloads.viewOnTracker' }));
    expect(opened).toHaveBeenCalledExactlyOnceWith('https://tracker.test/1');
  });

  it('says a download no title is known for, and why it failed', async () => {
    await open(<RowTitleCell dl={aDownload({ tmdbId: null, error: 'no space left' })} />);

    expect(screen.getByText('downloads.unlinked')).toBeTruthy();
    expect(screen.getByText('no space left')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('the progress of a download', () => {
  it('says how much of the whole is there', async () => {
    await open(
      <RowProgressCell dl={aDownload({ sizeBytes: 4096 })} progress={0.5} tone="accent" />,
    );

    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText(`${kilobytes(2)} / ${kilobytes(4)}`)).toBeTruthy();
  });

  it('says the share alone while the size is unknown', async () => {
    await open(<RowProgressCell dl={aDownload()} progress={0.5} tone="accent" />);

    expect(shown()).toBe('50%');
  });
});

describe('the speed of a download', () => {
  it('counts both ways and the peers of a torrent that runs', async () => {
    await speed({}, { active: true });

    expect(shown()).toBe(`${kilobytes(2)}/s${kilobytes(1)}/s3/8`);
  });

  it('gives one count when every peer seen is connected', async () => {
    await speed({}, { active: true, stat: { ...MOVING, peersSeen: 3 } });

    expect(shown()).toBe(`${kilobytes(2)}/s${kilobytes(1)}/s3`);
  });

  it('has no swarm to count for a download from usenet', async () => {
    await speed({ protocol: 'usenet' }, { active: true });

    expect(shown()).toBe(`${kilobytes(2)}/s`);
  });

  it.each([
    [
      'what a torrent gave back and its ratio',
      { lifetimeUploadedBytes: 1024, lifetimeDownloadedBytes: 2048 },
      `${kilobytes(1)}${echoT('downloads.ratioShort', { ratio: '0.50' })}`,
    ],
    [
      'no ratio for a torrent that took nothing',
      { lifetimeUploadedBytes: 1024, lifetimeDownloadedBytes: 0 },
      kilobytes(1),
    ],
    ['nothing for a torrent that gave nothing', { lifetimeDownloadedBytes: 2048 }, '-'],
    ['nothing for usenet', { protocol: 'usenet', lifetimeUploadedBytes: 1024 }, '-'],
  ])('once it rests, says %s', async (_, over, text) => {
    await speed(over);

    expect(shown()).toBe(text);
  });
});
