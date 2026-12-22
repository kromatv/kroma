// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aFile, anEpisode } from './contents.fixture';
import { ContentsModal } from './contents-modal.component';
import { aDownload } from './download.fixture';
import { back, open, pressOn, settle } from './module-stage.fixture';
import type { DownloadView } from './schemas';

const CONTENTS = 'GET /downloads/d1/contents';
const EPISODES = 'GET /downloads/episodes?tmdbId=7&season=1';
const PILOT = { episode: 1, name: 'Pilot', overview: null, airDate: null, stillUrl: null };
const FILM = { kind: 'movie', seasons: [], files: [aFile({ path: 'Dune.mkv' })] };

async function modal(dl: Partial<DownloadView> = {}, answers: Answers = {}) {
  const onEnd = vi.fn();
  await open(<ContentsModal />, { answers: { [CONTENTS]: FILM, ...answers } });
  act(() => {
    void ContentsModal.call({ dl: aDownload(dl) }).then(onEnd);
  });
  return { onEnd };
}

afterEach(cleanup);

describe('what a download holds', () => {
  it('names the download and says it is reading it', async () => {
    await modal();

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Rel.d1.mkv')).toBeTruthy();
    expect(screen.getByText('contents.reading')).toBeTruthy();
  });

  it('lists the files once they are read', async () => {
    await modal();
    await settle();

    expect(screen.queryByText('contents.reading')).toBeNull();
    expect(screen.getByText('Dune.mkv')).toBeTruthy();
  });

  it('names each episode the way the provider does', async () => {
    await modal(
      { tmdbId: 7, season: 1 },
      {
        [CONTENTS]: { kind: 'season', seasons: [1], files: [anEpisode(1, 1), anEpisode(1, 2)] },
        [EPISODES]: [PILOT],
      },
    );
    await settle();

    expect(screen.getByText('Pilot')).toBeTruthy();
  });

  it('leaves the episodes of another season under the name of their file', async () => {
    await modal(
      { tmdbId: 7, season: 1 },
      {
        [CONTENTS]: { kind: 'series', seasons: [1, 2], files: [anEpisode(1, 1), anEpisode(2, 1)] },
        [EPISODES]: [PILOT],
      },
    );
    await settle();

    expect(screen.getAllByText('Pilot')).toHaveLength(1);
    expect(screen.getByLabelText('Show/S2/e1.mkv').textContent).toBe('e1.mkv');
  });

  it('writes a release named like its title once', async () => {
    await modal({ releaseTitle: 'Dune' });

    expect(screen.getAllByText('Dune')).toHaveLength(1);
  });

  it('shows the poster when the title has one', async () => {
    await modal({ posterUrl: 'http://kroma.test/dune.jpg' });

    expect(document.querySelector('img')?.getAttribute('src')).toBe('http://kroma.test/dune.jpg');
  });

  it('says why the files could not be read', async () => {
    await modal({}, { [CONTENTS]: new Error('torrent gone') });
    await settle();

    expect(screen.getByText('torrent gone')).toBeTruthy();
    expect(screen.queryByText('contents.reading')).toBeNull();
  });

  it.each([
    ['the corner', () => pressOn(screen.getAllByLabelText('common.close')[0] ?? document.body)],
    ['the footer', () => pressOn(screen.getAllByLabelText('common.close')[1] ?? document.body)],
    ['back', back],
  ])('ends from %s', async (_where, leave) => {
    const { onEnd } = await modal();
    await settle();

    await leave();

    expect(onEnd).toHaveBeenCalledOnce();
  });
});
