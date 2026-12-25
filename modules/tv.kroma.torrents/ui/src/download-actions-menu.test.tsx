// @vitest-environment jsdom

import { brandedId } from '@kromatv/module-sdk';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aDownload } from './download.fixture';
import { DownloadActionsMenu, type DownloadHandlers } from './download-actions-menu.component';
import { downloadState } from './download-state';
import { open, press, pressOn } from './module-stage.fixture';
import type { DownloadView } from './schemas';

const FILM_ID = brandedId('ItemId').parse('itm_1');

const navigate = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

const handlers = {
  onPause: vi.fn(),
  onResume: vi.fn(),
  onRetry: vi.fn(),
  onAskPeers: vi.fn(),
  onRelink: vi.fn(),
  onContents: vi.fn(),
  onRemove: vi.fn(),
} satisfies DownloadHandlers;

async function menuOf(over: Partial<DownloadView>, { busy } = { busy: false }) {
  const dl = aDownload(over);
  await open(
    <DownloadActionsMenu dl={dl} state={downloadState(dl)} busy={busy} handlers={handlers} />,
  );
  await press('downloads.rowActions');
}

const items = () => screen.getAllByRole('menuitem');
const names = () => items().map((item) => item.textContent);
const choose = (name: string) => pressOn(screen.getByRole('menuitem', { name }));

const ALWAYS = ['downloads.retry', 'downloads.relink', 'contents.title', 'downloads.remove'];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('what the menu of a download offers', () => {
  it.each([
    ['one that runs', { status: 'downloading' }, ['downloads.pause', 'downloads.askPeers']],
    ['one that rests', { status: 'paused' }, ['downloads.resume']],
    ['one that is there', { status: 'imported' }, []],
    ['one from usenet', { status: 'downloading', protocol: 'usenet' }, ['downloads.pause']],
  ])('on %s', async (_, over, first) => {
    await menuOf(over);

    expect(names()).toEqual([...first, ...ALWAYS]);
  });

  it('holds back what changes the download while another change is under way', async () => {
    await menuOf({ status: 'paused', localId: FILM_ID }, { busy: true });

    const held = items().filter((item) => item.getAttribute('aria-disabled') === 'true');

    expect(held.map((item) => item.textContent)).toEqual([
      'downloads.resume',
      'downloads.retry',
      'downloads.relink',
      'downloads.remove',
    ]);
  });
});

describe('leaving the queue from the menu', () => {
  it.each([
    ['movie', '/movies/$id'],
    ['season', '/shows/$id'],
  ])('opens the page of a %s', async (kind, to) => {
    await menuOf({ kind, localId: FILM_ID });

    await choose('downloads.openInKroma');

    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to, params: { id: 'itm_1' } });
  });

  it('opens the page of the tracker beside this one', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    await menuOf({ detailsUrl: 'https://tracker.test/1' });

    await choose('downloads.viewOnTracker');

    expect(opened).toHaveBeenCalledExactlyOnceWith(
      'https://tracker.test/1',
      '_blank',
      'noopener,noreferrer',
    );
  });
});
