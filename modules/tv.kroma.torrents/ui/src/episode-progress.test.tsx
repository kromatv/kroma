// @vitest-environment jsdom

import { brandedId } from '@kromatv/module-sdk';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aDownload, IDLE } from './download.fixture';
import { EpisodeProgress } from './episode-progress.component';
import { open } from './module-stage.fixture';
import type { DownloadView } from './schemas';

const REQUEST = brandedId('RequestId').parse('r1');
const ASKED = { requestId: REQUEST, kind: 'season', season: 1, episodes: [3, 4] };

const progress = (...downloads: Partial<DownloadView>[]) =>
  open(<EpisodeProgress requestId={REQUEST} season={1} episode={3} />, {
    answers: {
      'GET /downloads': {
        downloads: downloads.map((download) => aDownload({ ...ASKED, ...download })),
        page: { page: 1, perPage: 50, total: downloads.length, pageCount: 1 },
        stats: IDLE,
        vpn: null,
      },
    },
  });

const shown = () => document.body.textContent;

afterEach(cleanup);

describe('how far along the download of an episode is', () => {
  it('reads the download that holds the episode', async () => {
    await progress(
      { requestId: brandedId('RequestId').parse('r2'), progress: 0.1 },
      { season: 2, progress: 0.2 },
      { episodes: [5], progress: 0.3 },
      { episodes: null, progress: 0.4 },
      { progress: 0.42 },
    );

    expect(shown()).toBe('42%');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('42');
  });

  it.each(['imported', 'failed'])('says nothing of a download that is %s', async (status) => {
    await progress({ status });

    expect(shown()).toBe('');
  });

  it.each([
    [1.2, '100%'],
    [-0.2, '0%'],
  ])('keeps a share of %d within the bar', async (share, percent) => {
    await progress({ progress: share });

    expect(shown()).toBe(percent);
  });
});
