// @vitest-environment jsdom
import { RequestId } from '@kromatv/client/requests';
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CoverageDraft } from './coverage-draft';
import { REQUESTED } from './request.fixture';
import { ledgerSeason, requestLedger } from './request-ledger.fixture';
import { useCoverageEdit } from './use-coverage-edit.hook';

const SAVE = 'PUT /requests/r1/coverage';
const SAVED: Answers = { [SAVE]: REQUESTED };
const REFUSED: Answers = { [SAVE]: new Error('locked') };

const CATALOG = {
  requestId: RequestId.parse('r1'),
  ledger: requestLedger({ seasons: [ledgerSeason(1), ledgerSeason(2)] }),
  failure: null,
  season: 1,
  episodes: null,
  episodesFailure: null,
  openSeason: () => undefined,
};

const EVERY_SEASON: CoverageDraft = { seasons: new Set([1, 2]), episodes: new Set() };
const FIRST_SEASON: CoverageDraft = { seasons: new Set([1]), episodes: new Set() };

const land = () => act(() => Promise.resolve());

function editor(answers: Answers = {}) {
  const host = moduleHost(answers);
  const { result } = renderHook(() => useCoverageEdit(CATALOG), host);
  const start = () => act(() => result.current.start?.());
  const change = (next: CoverageDraft | null) => act(() => result.current.change(next));
  const save = () => act(() => result.current.save());
  return { requests: host.requests, result, start, change, save };
}

describe('the pick over what a request covers', () => {
  it('opens on what the request asks for, one at a time', () => {
    const { result, start } = editor();

    start();

    expect(result.current).toMatchObject({ draft: EVERY_SEASON, episodeCount: 20, start: null });
  });

  it('saves nothing while none is open', () => {
    const { requests, result, save } = editor();

    save();

    expect(requests).toEqual([]);
    expect(result.current).toMatchObject({ draft: null, episodeCount: 0, saving: false });
  });

  it('closes once what it holds is saved', async () => {
    const { requests, result, start, change, save } = editor(SAVED);
    start();
    change(FIRST_SEASON);
    save();

    await land();

    expect(requests).toEqual([{ route: SAVE, body: { seasons: [1], episodes: null } }]);
    expect(result.current).toMatchObject({ draft: null, saving: false, failure: null });
  });

  it('stays open with why when the save fails, whatever changed since', async () => {
    const { result, start, change, save } = editor(REFUSED);
    start();
    save();
    change(FIRST_SEASON);

    await land();

    expect(result.current).toMatchObject({
      draft: FIRST_SEASON,
      saving: false,
      failure: 'requests.actionFailed',
    });
  });

  it.each([
    ['lands', SAVED],
    ['fails', REFUSED],
  ])('stays closed when it was cancelled and its save %s later', async (_how, answers) => {
    const { result, start, change, save } = editor(answers);
    start();
    save();
    change(null);

    await land();

    expect(result.current).toMatchObject({ draft: null, saving: false, failure: null });
  });

  it('says nothing of the save that failed before it', async () => {
    const { result, start, change, save } = editor(REFUSED);
    start();
    save();
    await land();
    change(null);

    start();

    expect(result.current).toMatchObject({ draft: EVERY_SEASON, failure: null });
  });

  it.each([
    ['lands', SAVED],
    ['fails', REFUSED],
  ])('is left alone when the save of a cancelled one %s after it opened', async (_how, answers) => {
    const { result, start, change, save } = editor(answers);
    start();
    save();
    change(null);
    start();
    change(FIRST_SEASON);

    await land();

    expect(result.current).toMatchObject({ draft: FIRST_SEASON, saving: false, failure: null });
  });
});
