// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aDownload } from './download.fixture';
import { LinkModal } from './link-modal.component';
import { aCandidate, candidatesOf } from './manual-grab.fixture';
import { back, fill, open, press, settle } from './module-stage.fixture';
import type { DownloadView } from './schemas';

const CANDIDATES = 'GET /downloads/d1/candidates';
const HEAT = 'GET /downloads/d1/candidates?q=Heat';
const LINK = 'PUT /downloads/d1/link';

async function modal(dl: Partial<DownloadView> = {}, answers: Answers = {}) {
  const ended: boolean[] = [];
  const host = await open(<LinkModal />, {
    answers: { [CANDIDATES]: candidatesOf([aCandidate()]), [LINK]: null, ...answers },
  });
  act(() => {
    void LinkModal.call({ dl: aDownload(dl) }).then((linked) => ended.push(linked));
  });
  return { ended, host };
}

const searchField = () =>
  screen.getByLabelText<HTMLInputElement>('downloads.linkSearchLabel', { selector: 'input' });

afterEach(cleanup);

describe('linking a download to a title', () => {
  it('says it is searching before the first answer', async () => {
    await modal();

    expect(screen.queryByText('downloads.linkNoResults')).toBeNull();
    expect(screen.queryByLabelText('downloads.linkPick')).toBeNull();
  });

  it('opens on the titles its release name could be, and the words that found them', async () => {
    await modal();

    await settle();

    expect(screen.getByText('Rel.d1.mkv')).toBeTruthy();
    expect(screen.getByText('Dune (2021)')).toBeTruthy();
    expect(searchField().value).toBe('Dune');
  });

  it('marks the title the download already has', async () => {
    await modal(
      {},
      {
        [CANDIDATES]: {
          ...candidatesOf([aCandidate(), aCandidate({ tmdbId: 1, title: 'Dune 1984' })]),
          currentTmdbId: 1,
        },
      },
    );

    await settle();

    expect(screen.getAllByText('downloads.linkCurrent')).toHaveLength(1);
  });

  it.each(['button', 'keyboard'])(
    'searches other words from the %s, and keeps them',
    async (from) => {
      await modal({}, { [HEAT]: candidatesOf([aCandidate({ title: 'Heat', year: null })]) });
      await settle();

      fill('downloads.linkSearchLabel', 'Heat');
      if (from === 'button') {
        await press('downloads.linkSearch');
      } else {
        fireEvent.keyDown(searchField(), { key: 'Enter' });
        await settle();
      }

      expect(screen.getByText('Heat')).toBeTruthy();
      expect(searchField().value).toBe('Heat');
    },
  );

  it.each([
    ['found nothing', candidatesOf([])],
    ['failed', new Error('provider down')],
  ])('says there is no such title when the search %s', async (_how, answer) => {
    await modal({}, { [HEAT]: answer });
    await settle();

    fill('downloads.linkSearchLabel', 'Heat');
    await press('downloads.linkSearch');

    expect(screen.getByText('downloads.linkNoResults')).toBeTruthy();
    expect(screen.queryByText('Dune (2021)')).toBeNull();
  });

  it('pins a film with no number', async () => {
    const { ended, host } = await modal();
    await settle();

    await press('downloads.linkPick');

    expect(screen.queryByText('downloads.linkNumbersHint')).toBeNull();
    expect(host.requests.at(-1)).toEqual({
      route: LINK,
      body: {
        kind: 'movie',
        tmdbId: 438631,
        title: 'Dune',
        year: 2021,
        season: null,
        episodes: null,
      },
    });
    expect(ended).toEqual([true]);
  });

  it('pins a season under its number', async () => {
    const { host } = await modal({ kind: 'season', season: 2 });
    await settle();

    await press('downloads.linkPick');

    expect(screen.queryByLabelText('downloads.episode')).toBeNull();
    expect(host.requests.at(-1)?.body).toMatchObject({ kind: 'season', season: 2, episodes: null });
  });

  it('pins an episode under the numbers the person sets', async () => {
    const { host } = await modal({ kind: 'episode', season: 2, episodes: [3] });
    await settle();

    fill('downloads.season', '4');
    fill('downloads.episode', '5');
    await press('downloads.linkPick');

    expect(host.requests.at(-1)?.body).toMatchObject({ season: 4, episodes: [5] });
  });

  it('starts from the first episode of the first season when the release named none', async () => {
    const { host } = await modal({ kind: 'episode' });
    await settle();

    await press('downloads.linkPick');

    expect(host.requests.at(-1)?.body).toMatchObject({ season: 1, episodes: [1] });
  });

  it('stays open and says so when the title was not pinned', async () => {
    const { ended } = await modal({}, { [LINK]: new Error('locked') });
    await settle();

    await press('downloads.linkPick');

    expect(screen.getByText('downloads.linkFailed')).toBeTruthy();
    expect(ended).toEqual([]);
  });

  it.each(['cancel', 'back'])('changes nothing on %s', async (way) => {
    const { ended, host } = await modal();
    await settle();

    await (way === 'cancel' ? press('common.cancel') : back());

    expect(ended).toEqual([false]);
    expect(host.requests.map(({ route }) => route)).toEqual([CANDIDATES]);
  });
});
