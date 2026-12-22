// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aDownload } from './download.fixture';
import DownloadsPage from './downloads-page.component';
import { fill, mount, open, press, pressOn } from './module-stage.fixture';
import type { DownloadStatsView, DownloadsView } from './schemas';

const DUNE = aDownload({ tmdbId: 438631 });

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

const QUEUE: DownloadsView = {
  downloads: [DUNE],
  vpn: null,
  page: { page: 1, perPage: 10, total: 12, pageCount: 2 },
  stats: IDLE,
};

const FIRST_PAGE = 'GET /downloads?page=1';

const BUSY: DownloadsView = { ...QUEUE, stats: { ...IDLE, active: 1 } };

const DONE = { count: 1 };

function page(answers: Answers = {}, permissions = ['requests.manage']) {
  return open(<DownloadsPage />, {
    permissions,
    answers: { [FIRST_PAGE]: QUEUE, 'GET /download-clients': { clients: [] }, ...answers },
  });
}

function sent(host: Awaited<ReturnType<typeof page>>) {
  return host.requests.map(({ route }) => route);
}

const readsOf = (host: Awaited<ReturnType<typeof page>>) =>
  sent(host).filter((route) => route === FIRST_PAGE).length;

async function rowAction(name: string) {
  await press('downloads.rowActions');
  await pressOn(screen.getByRole('menuitem', { name }));
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(cleanup);

describe('the downloads page', () => {
  it('turns away a user who may manage neither requests nor settings', async () => {
    await page({}, []);

    expect(screen.getByText('modules.accessDenied')).toBeTruthy();
    expect(screen.queryByText('admin.downloadsTitle')).toBeNull();
  });

  it('holds the shape of the page while the queue loads', () => {
    mount(<DownloadsPage />, { permissions: ['requests.manage'] });

    expect(screen.getByLabelText('common.loading')).toBeTruthy();
  });

  it('offers to ask again when the queue cannot be read', async () => {
    const host = await page({ [FIRST_PAGE]: new Error('engine down') });

    await press('error.retry');

    expect(screen.getByText('modules.loadFailed')).toBeTruthy();
    expect(readsOf(host)).toBe(2);
  });

  it('keeps the settings of the engine from a moderator', async () => {
    await page();

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.queryByLabelText('downloads.settings')).toBeNull();
    expect(screen.queryByText('dlclients.sectionTitle')).toBeNull();
  });

  it('lets an administrator reach the clients and the limits', async () => {
    await page({}, ['settings.manage']);

    expect(screen.getByLabelText('downloads.settings')).toBeTruthy();
    expect(screen.getByText('dlclients.sectionTitle')).toBeTruthy();
  });

  it('says whether the tunnel protects the downloads once a tunnel is there', async () => {
    await page({
      [FIRST_PAGE]: { ...QUEUE, vpn: { connected: true, exitIp: '10.2.0.2', paused: false } },
    });

    expect(screen.getByText('downloads.vpnOk {"ip":"10.2.0.2"}')).toBeTruthy();
  });

  it('draws no pager under an empty queue', async () => {
    await page({
      [FIRST_PAGE]: {
        ...QUEUE,
        downloads: [],
        page: { page: 1, perPage: 10, total: 0, pageCount: 0 },
      },
    });

    expect(screen.getByText('downloads.empty')).toBeTruthy();
    expect(screen.queryByText(/downloads.pageOf/)).toBeNull();
  });
});

describe('moving through the queue', () => {
  it('says which rows are on screen and turns to the next page', async () => {
    await page({
      'GET /downloads?page=2': {
        ...QUEUE,
        downloads: [aDownload({ id: 'd11', title: 'Severance' })],
        page: { page: 2, perPage: 10, total: 12, pageCount: 2 },
      },
    });

    const firstPage = screen.queryByText('downloads.pageOf {"first":"1","last":"10","total":"12"}');
    await pressOn(screen.getByRole('button', { name: /next/i }));

    expect(firstPage).not.toBeNull();
    expect(screen.getByText('Severance')).toBeTruthy();
    expect(
      screen.getByText('downloads.pageOf {"first":"11","last":"12","total":"12"}'),
    ).toBeTruthy();
  });

  it('keeps the rows it has while the next ones load', async () => {
    await page();

    await pressOn(screen.getByRole('button', { name: /next/i }));

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.queryByText('modules.loadFailed')).toBeNull();
  });

  it('searches the first page once the typing settles', async () => {
    const host = await page({ 'GET /downloads?page=1&q=dune': QUEUE });

    fill('downloads.searchLabel', 'du');
    fill('downloads.searchLabel', 'dune');

    await waitFor(() => expect(sent(host)).toContain('GET /downloads?page=1&q=dune'));
    expect(sent(host)).not.toContain('GET /downloads?page=1&q=du');
  });
});

describe('what the server says while the page is open', () => {
  it('draws the live frame over the row it is for', async () => {
    const host = await page();

    act(() =>
      host.emit('download.progress', {
        id: 'd1',
        progress: 0.75,
        downBps: 0,
        upBps: 0,
        peers: 1,
        peersSeen: 1,
        state: 'downloading',
      }),
    );

    expect(screen.getByText('downloads.st.downloading · 75%')).toBeTruthy();
  });

  it.each(['download.completed', 'request.updated', 'vpn.status'])(
    'reads the queue again on %s, once for a burst',
    async (event) => {
      const host = await page();

      act(() => {
        host.emit(event);
        host.emit(event);
      });

      await waitFor(() => expect(readsOf(host)).toBe(2));
    },
  );

  it('leaves the queue alone on an event about something else', async () => {
    const host = await page();

    act(() => host.emit('library.updated'));

    expect(readsOf(host)).toBe(1);
  });
});

describe('acting on the whole queue', () => {
  it('offers nothing while nothing is active', async () => {
    await page();

    expect(screen.queryByLabelText('downloads.pauseAll')).toBeNull();
  });

  it.each([
    ['downloads.pauseAll', 'POST /downloads/pause-all'],
    ['downloads.resumeAll', 'POST /downloads/resume-all'],
    ['downloads.askPeers', 'POST /downloads/reannounce'],
  ])('sends %s, then reads the queue again', async (name, route) => {
    const host = await page({ [FIRST_PAGE]: BUSY, [route]: DONE });

    await press(name);

    expect(sent(host)).toContain(route);
    expect(readsOf(host)).toBe(2);
  });

  it('gives the buttons back when the server refuses', async () => {
    const host = await page({ [FIRST_PAGE]: BUSY });

    await press('downloads.pauseAll');
    await press('downloads.resumeAll');

    expect(sent(host)).toContain('POST /downloads/resume-all');
  });
});

describe('acting on one download', () => {
  it.each([
    ['downloading', 'downloads.pause', 'POST /downloads/d1/pause'],
    ['paused', 'downloads.resume', 'POST /downloads/d1/resume'],
    ['failed', 'downloads.retry', 'POST /downloads/d1/retry'],
    ['downloading', 'downloads.askPeers', 'POST /downloads/d1/reannounce'],
  ])('on a %s one, sends %s and reads the queue again', async (status, name, route) => {
    const host = await page({
      [FIRST_PAGE]: { ...QUEUE, downloads: [aDownload({ status })] },
      [route]: null,
    });

    await rowAction(name);

    expect(sent(host)).toContain(route);
    expect(readsOf(host)).toBe(2);
  });

  it('shows what the torrent holds', async () => {
    const host = await page();

    await rowAction('contents.title');

    expect(screen.getByText('contents.title')).toBeTruthy();
    expect(sent(host)).toContain('GET /downloads/d1/contents');
  });

  it('reads the queue again once a download has its title pinned', async () => {
    const host = await page({
      'GET /downloads/d1/candidates': {
        query: 'Dune',
        kind: 'movie',
        year: 2021,
        currentTmdbId: null,
        pinned: false,
        results: [
          {
            tmdbId: 438631,
            kind: 'movie',
            title: 'Dune',
            year: 2021,
            overview: null,
            posterUrl: null,
            score: 1,
          },
        ],
      },
      'PUT /downloads/d1/link': null,
    });

    await rowAction('downloads.relink');
    await press('downloads.linkPick');

    expect(readsOf(host)).toBe(2);
  });

  it('leaves the queue alone when the person gives up on pinning a title', async () => {
    const host = await page();

    await rowAction('downloads.relink');
    await press('common.cancel');

    expect(readsOf(host)).toBe(1);
  });

  it('removes a download and its data once the person confirms', async () => {
    const host = await page({ 'DELETE /downloads/d1?deleteData=true': null });

    await rowAction('downloads.remove');
    const before = sent(host);
    await press('downloads.removeConfirm');

    expect(before).not.toContain('DELETE /downloads/d1?deleteData=true');
    expect(sent(host)).toContain('DELETE /downloads/d1?deleteData=true');
    expect(screen.queryByText('downloads.removeTitle')).toBeNull();
    expect(readsOf(host)).toBe(2);
  });

  it('keeps the data when the person unticks the box', async () => {
    const host = await page({ 'DELETE /downloads/d1': null });

    await rowAction('downloads.remove');
    await pressOn(screen.getByRole('checkbox'));
    await press('downloads.removeConfirm');

    expect(sent(host)).toContain('DELETE /downloads/d1');
  });

  it('removes nothing when the person cancels', async () => {
    const host = await page();

    await rowAction('downloads.remove');
    await press('common.cancel');

    expect(screen.queryByText('downloads.removeTitle')).toBeNull();
    expect(sent(host).filter((route) => route.startsWith('DELETE'))).toEqual([]);
  });
});

describe('the tools above the queue', () => {
  it('opens the manual add and closes it again', async () => {
    await page();

    await press('manual.title');
    const opened = screen.queryByLabelText('manual.sourceLabel');
    await press('common.cancel');

    expect(opened).not.toBeNull();
    expect(screen.queryByLabelText('manual.sourceLabel')).toBeNull();
  });

  it('reads the queue again once the limits are saved', async () => {
    const limits = { downKbps: 0, upKbps: 0, maxActive: 3 };
    const host = await page({ 'GET /downloads/limits': limits, 'PUT /downloads/limits': limits }, [
      'settings.manage',
    ]);

    await press('downloads.settings');
    await press('common.save');

    expect(readsOf(host)).toBe(2);
  });

  it('leaves the queue alone when the limits are not saved', async () => {
    const host = await page({ 'GET /downloads/limits': { downKbps: 0, upKbps: 0, maxActive: 3 } }, [
      'settings.manage',
    ]);

    await press('downloads.settings');
    await press('common.cancel');

    expect(readsOf(host)).toBe(1);
  });
});
