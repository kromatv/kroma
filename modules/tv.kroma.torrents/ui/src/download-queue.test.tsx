// @vitest-environment jsdom

import { onScreen, createStyleTestHost } from '@kromatv/ui/testing';
import { cleanup, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadHandlers } from './download-actions-menu.component';
import { aDownload } from './download.fixture';
import { DownloadQueue } from './download-queue.component';
import type { LiveDl } from './download-state';
import type { DownloadView } from './schemas';
import { useDownloadsTable } from './use-downloads-table.hook';

const styleHost = createStyleTestHost();

const PAGE = { page: 1, perPage: 10, total: 2, pageCount: 1 };

const IDLE: DownloadHandlers = {
  onPause: () => undefined,
  onResume: () => undefined,
  onRetry: () => undefined,
  onAskPeers: () => undefined,
  onRelink: () => undefined,
  onContents: () => undefined,
  onRemove: () => undefined,
};

const DUNE = aDownload({ sizeBytes: 4 * 1024 ** 3, tmdbId: 438631 });

const SHOW = aDownload({
  id: 'd2',
  kind: 'episode',
  title: 'Severance',
  season: 2,
  episodes: [3],
  status: 'imported',
  progress: 1,
  tmdbId: 95396,
});

function queueOf(downloads: DownloadView[]) {
  const { result } = renderHook(() =>
    useDownloadsTable({ downloads, page: PAGE, query: {}, onQueryChange: () => undefined }),
  );
  return result.current;
}

function show(downloads: DownloadView[], live: Record<string, LiveDl> = {}) {
  styleHost.render(
    onScreen(
      <DownloadQueue
        queue={queueOf(downloads)}
        live={live}
        busy={false}
        handlersFor={() => IDLE}
      />,
    ),
  );
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  styleHost.pinDesignWidth();
});

describe('the download queue on a phone', () => {
  beforeEach(() => {
    styleHost.pinDesignWidth(390);
  });

  it('lists each download as a row with no column headings', () => {
    show([DUNE, SHOW]);

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Severance')).toBeTruthy();
    expect(screen.queryAllByRole('columnheader')).toHaveLength(0);
  });

  it('says what a download is doing in one line of facts', () => {
    show([DUNE], {
      d1: {
        progress: 0.25,
        downBps: 2 * 1024 ** 2,
        upBps: 0,
        peers: 3,
        peersSeen: 3,
        state: 'downloading',
      },
    });

    expect(screen.getByText('downloads.st.downloading · 25% · 4.0 GB · 2.0 MB/s')).toBeTruthy();
  });

  it('names the episodes and drops the share once a download is done', () => {
    show([SHOW]);

    expect(screen.getByText('S02E03 · downloads.st.imported')).toBeTruthy();
  });

  it('warns when a download is linked to no title', () => {
    show([aDownload({ tmdbId: null })]);

    expect(screen.getByText('downloads.unlinked · downloads.st.downloading · 50%')).toBeTruthy();
  });

  it('keeps each row its menu of actions', () => {
    show([DUNE, SHOW]);

    expect(screen.getAllByLabelText('downloads.rowActions')).toHaveLength(2);
  });
});

describe('the download queue from a tablet up', () => {
  beforeEach(() => {
    styleHost.pinDesignWidth(1200);
  });

  it('keeps the table and its headings', () => {
    show([DUNE, SHOW]);

    expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(4);
    expect(screen.getByText('Dune')).toBeTruthy();
  });
});

describe('an empty download queue', () => {
  it('says so in a small note on any width', () => {
    styleHost.pinDesignWidth(1200);

    show([]);

    expect(screen.getByText('downloads.empty')).toBeTruthy();
    expect(screen.queryAllByRole('columnheader')).toHaveLength(0);
  });
});
