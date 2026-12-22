// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aRelease, INSPECTED_EPISODE } from './manual-grab.fixture';
import { SourceStep } from './manual-grab-source.component';
import { fill, open, press, settle } from './module-stage.fixture';
import type { ReleaseSource } from './release-source';

const MIB = 1024 ** 2;

const LINKED: ReleaseSource = {
  magnet: 'magnet:?xt=urn:btih:pasted',
  protocol: 'torrent',
  releaseTitle: '',
  detailsUrl: null,
  kind: 'movie',
  title: '',
  year: null,
  season: null,
  episodes: null,
};

interface StepOptions {
  results?: ReturnType<typeof aRelease>[];
  protocols?: string[];
  answers?: Answers;
}

async function step({ results = [], protocols = ['torrent'], answers }: StepOptions = {}) {
  const picked: ReleaseSource[] = [];
  const search = {
    query: 'dune',
    setQuery: () => undefined,
    searching: false,
    searchErr: null,
    results,
    onSearch: () => undefined,
  };
  await open(
    <SourceStep search={search} protocols={protocols} onPicked={(source) => picked.push(source)} />,
    { answers },
  );
  return picked;
}

function torrentOf(size: number, name = 'severance.torrent') {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

async function drop(file: File) {
  fireEvent.drop(screen.getByRole('button', { name: 'manual.chooseFile' }), {
    dataTransfer: { files: [file] },
  });
  await settle();
}

const disabled = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';

afterEach(cleanup);

describe('a release picked from the search', () => {
  it.each([
    [{}, { kind: 'movie', season: null, episodes: null }],
    [{ season: 2 }, { kind: 'season', season: 2, episodes: null }],
    [
      { season: 2, episode: 3 },
      { kind: 'episode', season: 2, episodes: [3] },
    ],
  ])('reads %o as what it covers', async (facts, expected) => {
    const picked = await step({ results: [aRelease(facts)] });

    await press(aRelease().title);

    expect(picked).toEqual([expect.objectContaining(expected)]);
  });

  it('hands on the link, the page and the parsed name', async () => {
    const release = aRelease({ protocol: 'usenet', detailsUrl: 'https://yts.test/dune' });
    const picked = await step({ results: [release] });

    await press(release.title);

    expect(picked).toEqual([
      {
        magnet: 'magnet:?xt=urn:btih:dune',
        protocol: 'usenet',
        releaseTitle: 'Dune.2021.1080p.BluRay.x265-GRP',
        detailsUrl: 'https://yts.test/dune',
        kind: 'movie',
        title: 'Dune',
        year: 2021,
        season: null,
        episodes: null,
      },
    ]);
  });

  it('hands on no link where the indexer gave none', async () => {
    const picked = await step({ results: [aRelease({ downloadUrl: null })] });

    await press(aRelease().title);

    expect(picked).toEqual([expect.objectContaining({ magnet: '' })]);
  });
});

describe('a pasted link', () => {
  it('waits for something other than blanks', async () => {
    await step();

    await press('manual.sourceMagnet');
    fill('manual.magnet', '   ');

    expect(disabled('manual.next')).toBe(true);
  });

  it('is a magnet when a torrent is all the clients take', async () => {
    const picked = await step();

    await press('manual.sourceMagnet');
    fill('manual.magnet', ' magnet:?xt=urn:btih:pasted ');
    await press('manual.next');

    expect(screen.queryByLabelText('manual.protocol')).toBeNull();
    expect(screen.getByText('manual.magnetHint')).toBeTruthy();
    expect(picked).toEqual([LINKED]);
  });

  it('goes out in the protocol picked for it', async () => {
    const picked = await step({ protocols: ['torrent', 'usenet'] });

    await press('manual.sourceMagnet');
    await press('protocol.usenet');
    fill('manual.link', 'https://indexer.test/nzb');
    await press('manual.next');

    expect(screen.getByText('manual.linkHint')).toBeTruthy();
    expect(picked).toEqual([{ ...LINKED, magnet: 'https://indexer.test/nzb', protocol: 'usenet' }]);
  });

  it('goes out in the only protocol the clients take', async () => {
    const picked = await step({ protocols: ['usenet'] });

    await press('manual.sourceMagnet');
    fill('manual.link', 'https://indexer.test/nzb');
    await press('manual.next');

    expect(picked).toEqual([expect.objectContaining({ protocol: 'usenet' })]);
  });

  it('falls back to a torrent while no client says what it takes', async () => {
    const picked = await step({ protocols: [] });

    await press('manual.sourceMagnet');
    fill('manual.magnet', 'magnet:?xt=urn:btih:pasted');
    await press('manual.next');

    expect(picked).toEqual([LINKED]);
  });
});

describe('a dropped torrent', () => {
  it('is the release the server reads in it', async () => {
    const picked = await step({ answers: { 'POST /downloads/torrent': INSPECTED_EPISODE } });

    await press('manual.sourceFile');
    await drop(torrentOf(10));

    expect(picked).toEqual([
      {
        magnet: 'magnet:?xt=urn:btih:severance',
        protocol: 'torrent',
        releaseTitle: 'Severance.S02E03.1080p',
        detailsUrl: null,
        kind: 'episode',
        title: 'Severance',
        year: 2022,
        season: 2,
        episodes: [3, 4],
      },
    ]);
  });

  it('may have no title to read', async () => {
    const picked = await step({
      answers: { 'POST /downloads/torrent': { ...INSPECTED_EPISODE, title: null } },
    });

    await press('manual.sourceFile');
    await drop(torrentOf(10));

    expect(picked).toEqual([expect.objectContaining({ title: '' })]);
  });

  it('says why the server refused it', async () => {
    const picked = await step({ answers: { 'POST /downloads/torrent': new Error('not bencode') } });

    await press('manual.sourceFile');
    await drop(torrentOf(10));

    expect(screen.getByText('not bencode')).toBeTruthy();
    expect(picked).toEqual([]);
  });

  it.each([
    ['too large', torrentOf(MIB + 1), 'manual.fileTooBig {"name":"severance.torrent"}'],
    [
      'another kind',
      torrentOf(10, 'severance.mkv'),
      'manual.fileWrongKind {"name":"severance.mkv"}',
    ],
  ])('is turned away when it is %s', async (_why, file, told) => {
    const picked = await step();

    await press('manual.sourceFile');
    await drop(file);

    expect(screen.getByText(told)).toBeTruthy();
    expect(picked).toEqual([]);
  });

  it('takes back the refusal once a good file follows', async () => {
    await step({ answers: { 'POST /downloads/torrent': INSPECTED_EPISODE } });

    await press('manual.sourceFile');
    await drop(torrentOf(MIB + 1));
    await drop(torrentOf(MIB));

    expect(screen.queryByText(/manual.fileTooBig/)).toBeNull();
  });
});
