// @vitest-environment jsdom

import type { TorrentAnalysis } from '@kromatv/module-acquisition/schemas';
import { moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { anEpisode } from './contents.fixture';
import { lateAnswers } from './late-answers.fixture';
import { sourceFromLink } from './release-source';
import { useTorrentReading } from './use-torrent-reading.hook';

const api = vi.hoisted(() => ({ analyze: vi.fn() }));

vi.mock('@kromatv/module-acquisition/api', () => ({ useAcquisitionApi: () => api }));

const FIRST = sourceFromLink('magnet:?xt=first', 'torrent');
const SECOND = sourceFromLink('magnet:?xt=second', 'torrent');
const NO_FILES = sourceFromLink('https://nzb.test/second', 'usenet');

const seasonOf = (season: number): TorrentAnalysis => ({
  kind: 'season',
  seasons: [season],
  files: [anEpisode(season, 1), anEpisode(season, 2)],
});

function reader() {
  const late = lateAnswers<TorrentAnalysis>();
  api.analyze.mockImplementation(late.ask);
  const heard: TorrentAnalysis[] = [];
  const { result } = renderHook(
    () => useTorrentReading((found) => heard.push(found)),
    moduleHost(),
  );
  const read = (source: typeof FIRST) => act(() => result.current.read(source));
  return { late, heard, result, read };
}

describe('the files of a release', () => {
  it('are all picked once they are read', async () => {
    const { late, heard, result, read } = reader();
    read(FIRST);

    await late.land(0, seasonOf(1));

    expect(result.current.reading).toEqual({
      analysis: seasonOf(1),
      analyzing: false,
      error: null,
    });
    expect(result.current.selection.selected).toEqual(new Set([101, 102]));
    expect(heard).toEqual([seasonOf(1)]);
  });

  it('are never those of the release picked before it', async () => {
    const { late, heard, result, read } = reader();
    read(FIRST);
    read(SECOND);
    await late.land(1, seasonOf(2));

    await late.land(0, seasonOf(1));

    expect(result.current.reading.analysis).toEqual(seasonOf(2));
    expect(result.current.selection.selected).toEqual(new Set([201, 202]));
    expect(heard).toEqual([seasonOf(2)]);
  });

  it('are still being read when only the release before it failed', async () => {
    const { late, result, read } = reader();
    read(FIRST);
    read(SECOND);

    await late.fail(0, new Error('no peers'));

    expect(result.current.reading).toEqual({ analysis: null, analyzing: true, error: null });
  });

  it('are not waited for once a release with none takes the place of a torrent', async () => {
    const { late, heard, result, read } = reader();
    read(FIRST);
    read(NO_FILES);
    const { analyzing } = result.current.reading;

    await late.land(0, seasonOf(1));

    expect(analyzing).toBe(false);
    expect(result.current.reading.analysis).toBeNull();
    expect(heard).toEqual([]);
  });

  it('say why they could not be read', async () => {
    const { late, result, read } = reader();
    read(FIRST);

    await late.fail(0, new Error('no peers'));

    expect(result.current.reading).toEqual({
      analysis: null,
      analyzing: false,
      error: 'manual.analyzeFailed',
    });
  });
});
