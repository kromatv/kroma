// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aFile, anEpisode } from './contents.fixture';
import { ManualGrabModal } from './manual-grab.component';
import { aCandidate, aRelease, candidatesOf, INSPECTED_EPISODE } from './manual-grab.fixture';
import { back, fill, open, press, settle } from './module-stage.fixture';

const SEARCH = 'POST /acquisition/search';
const ANALYZE = 'POST /acquisition/analyze';
const ADD = 'POST /acquisition/add';

const FILM = { kind: 'movie', seasons: [], files: [aFile()] };
const SEASON = { kind: 'season', seasons: [2], files: [anEpisode(2, 1), anEpisode(2, 2)] };

function found(...releases: ReturnType<typeof aRelease>[]) {
  return { releases, indexers: [] };
}

async function modal(overrides: Answers = {}) {
  const said: string[] = [];
  const answers: Record<string, unknown> = {
    'GET /download-clients': { clients: [] },
    [SEARCH]: found(aRelease()),
    [ANALYZE]: FILM,
    'GET /downloads/candidates?q=Dune&kind=movie&year=2021': candidatesOf([aCandidate()]),
    [ADD]: { id: 'd1' },
    ...overrides,
  };
  const host = await open(
    <ManualGrabModal onClose={() => said.push('closed')} onAdded={() => said.push('added')} />,
    { answers },
  );
  const bodyOf = (route: string) => host.requests.find((sent) => sent.route === route)?.body;
  return { said, host, answers, bodyOf };
}

async function pickFirstResult() {
  fill('manual.search', 'dune');
  await press('manual.search');
  await press(aRelease().title);
}

async function dropTorrent() {
  await press('manual.sourceFile');
  fireEvent.drop(screen.getByRole('button', { name: 'manual.chooseFile' }), {
    dataTransfer: { files: [new File(['x'], 'severance.torrent')] },
  });
  await settle();
}

const stepNamed = (name: string) => screen.queryByLabelText(new RegExp(`flow.step.*${name}`));

afterEach(cleanup);

describe('adding a release by hand', () => {
  it('opens on where the release comes from, with nothing further to go to', async () => {
    await modal();

    expect(screen.getByLabelText('manual.sourceLabel')).toBeTruthy();
    expect(screen.queryByLabelText('manual.next')).toBeNull();
    expect(screen.getByLabelText('common.cancel')).toBeTruthy();
  });

  it.each(['cancel', 'back'])('leaves on %s and adds nothing', async (way) => {
    const { said, host } = await modal();

    await (way === 'cancel' ? press('common.cancel') : back());

    expect(said).toEqual(['closed']);
    expect(host.requests.map(({ route }) => route)).not.toContain(ADD);
  });

  it('takes a film from the search to the queue under the title picked for it', async () => {
    const { said, bodyOf } = await modal();

    await pickFirstResult();
    await press('downloads.linkPick');
    await press('manual.next');
    await press('manual.add');

    expect(bodyOf(ANALYZE)).toEqual({ magnetOrUrl: 'magnet:?xt=urn:btih:dune' });
    expect(bodyOf(ADD)).toEqual({
      magnetOrUrl: 'magnet:?xt=urn:btih:dune',
      protocol: 'torrent',
      releaseTitle: 'Dune.2021.1080p.BluRay.x265-GRP',
      kind: 'movie',
      title: 'Dune',
      year: 2021,
      season: null,
      episode: null,
      tmdbId: 438631,
      onlyFiles: null,
      detailsUrl: null,
    });
    expect(said).toEqual(['added', 'closed']);
  });

  it('asks for the picked files alone, in their order, when some are left out', async () => {
    const { bodyOf } = await modal({
      [ANALYZE]: { ...SEASON, files: [anEpisode(2, 1), anEpisode(2, 3), anEpisode(2, 2)] },
    });

    await pickFirstResult();
    await press('manual.next');
    await press('e1.mkv');
    await press('e2.mkv');
    await press('e2.mkv');
    await press('manual.add');

    expect(bodyOf(ADD)).toMatchObject({ onlyFiles: [202, 203] });
  });

  it('asks for the whole torrent when no file is left ticked', async () => {
    const { bodyOf } = await modal();

    await pickFirstResult();
    await press('manual.next');
    await press('film.mkv');
    await press('manual.add');

    expect(bodyOf(ADD)).toMatchObject({ onlyFiles: null });
  });

  it('believes the files over the release name about what the grab is for', async () => {
    const { bodyOf } = await modal({ [ANALYZE]: SEASON });

    await pickFirstResult();
    await press('manual.next');
    await press('manual.add');

    expect(bodyOf(ADD)).toMatchObject({ kind: 'season', season: 2, episode: null });
  });

  it('keeps what the release name says when the files say nothing', async () => {
    const { bodyOf } = await modal({
      [SEARCH]: found(aRelease({ season: 4, episode: 5 })),
      [ANALYZE]: { kind: 'unknown', seasons: [], files: [] },
    });

    await pickFirstResult();
    await press('manual.next');
    await press('manual.add');

    expect(bodyOf(ADD)).toMatchObject({ kind: 'episode', season: 4, episode: 5 });
  });

  it('takes a dropped torrent as the release it describes', async () => {
    const { bodyOf } = await modal({
      'POST /downloads/torrent': INSPECTED_EPISODE,
      [ANALYZE]: { kind: 'unknown', seasons: [], files: [] },
    });

    await dropTorrent();
    await press('manual.next');
    await press('manual.add');

    expect(bodyOf(ADD)).toEqual({
      magnetOrUrl: 'magnet:?xt=urn:btih:severance',
      protocol: 'torrent',
      releaseTitle: 'Severance.S02E03.1080p',
      kind: 'episode',
      title: 'Severance',
      year: 2022,
      season: 2,
      episode: 3,
      tmdbId: null,
      onlyFiles: null,
      detailsUrl: null,
    });
  });

  it('goes from a pasted link to the title, with no name to go by', async () => {
    const { bodyOf } = await modal();

    await press('manual.sourceMagnet');
    fill('manual.magnet', ' magnet:?xt=urn:btih:pasted ');
    await press('manual.next');
    await press('manual.next');
    await press('manual.add');

    expect(bodyOf(ANALYZE)).toEqual({ magnetOrUrl: 'magnet:?xt=urn:btih:pasted' });
    expect(bodyOf(ADD)).toMatchObject({
      magnetOrUrl: 'magnet:?xt=urn:btih:pasted',
      releaseTitle: null,
      title: null,
      year: null,
      kind: 'movie',
    });
  });

  it('keeps the title already picked when another release takes its place', async () => {
    await modal();

    await pickFirstResult();
    await press('downloads.linkPick');
    await press('manual.back');
    await press(aRelease().title);

    expect(screen.getByText('manual.linked')).toBeTruthy();
    expect(screen.getByText('Dune (2021)')).toBeTruthy();
  });

  it('asks nothing about the files of a release that joins no swarm', async () => {
    const { host } = await modal({ [SEARCH]: found(aRelease({ protocol: 'usenet' })) });

    await pickFirstResult();

    expect(host.requests.map(({ route }) => route)).not.toContain(ANALYZE);
    expect(stepNamed('manual.step.files')).toBeNull();
    expect(screen.getByLabelText('manual.add')).toBeTruthy();
  });

  it('asks nothing about the files of a release with no link', async () => {
    const { host } = await modal({ [SEARCH]: found(aRelease({ downloadUrl: null })) });

    await pickFirstResult();

    expect(host.requests.map(({ route }) => route)).not.toContain(ANALYZE);
  });

  it('reads the files again after a failure, from the files step', async () => {
    const { answers } = await modal({ [ANALYZE]: new Error('no peers') });

    await pickFirstResult();
    await press('manual.next');
    const failure = screen.queryByText('no peers');
    answers[ANALYZE] = FILM;
    await press('manual.analyze');

    expect(failure).not.toBeNull();
    expect(screen.queryByText('no peers')).toBeNull();
    expect(screen.getByText('film.mkv')).toBeTruthy();
  });

  it('stays open and says why when the add fails', async () => {
    const { said } = await modal({ [ADD]: new Error('client offline') });

    await pickFirstResult();
    await press('manual.next');
    await press('manual.add');

    expect(screen.getByText('client offline')).toBeTruthy();
    expect(said).toEqual([]);
  });

  it('names the episodes of the picked title in the file list', async () => {
    await modal({
      [SEARCH]: found(aRelease({ parsedTitle: 'Dune', season: 2 })),
      [ANALYZE]: SEASON,
      'GET /downloads/candidates?q=Dune&kind=season&year=2021': candidatesOf([aCandidate()]),
      'GET /downloads/episodes?tmdbId=438631&season=2': [
        { episode: 1, name: 'Hello, Ms. Cobel', overview: null, airDate: null, stillUrl: null },
      ],
    });

    await pickFirstResult();
    await press('downloads.linkPick');
    await press('manual.next');

    expect(screen.getByText('Hello, Ms. Cobel')).toBeTruthy();
  });
});
