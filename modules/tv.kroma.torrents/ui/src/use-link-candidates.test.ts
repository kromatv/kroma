// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { lateAnswers } from './late-answers.fixture';
import { aCandidate, candidatesOf } from './manual-grab.fixture';
import type { MatchCandidatesView } from './schemas';
import { useLinkCandidates } from './use-link-candidates.hook';

const api = vi.hoisted(() => ({ candidates: vi.fn() }));

vi.mock('./api.hook', () => ({ useTorrentsApi: () => api }));

const GUESS = candidatesOf([aCandidate()]);
const HEAT = { ...candidatesOf([aCandidate({ title: 'Heat' })]), query: 'Heat' };

function picker() {
  const late = lateAnswers<MatchCandidatesView>();
  api.candidates.mockReset().mockImplementation(late.ask);
  const { result } = renderHook(() => useLinkCandidates('d1'));
  const type = (words: string) => act(() => result.current.setWords(words));
  const search = () => act(() => result.current.search());
  return { late, result, type, search };
}

describe('the titles a download could be for', () => {
  it('open on the guess of the server and the words that made it', async () => {
    const { late, result } = picker();

    await late.land(0, GUESS);

    expect(result.current).toMatchObject({ found: GUESS, words: 'Dune', searching: false });
  });

  it.each(['Heat', ''])('leave %j as the person typed it before the guess came', async (words) => {
    const { late, result, type } = picker();
    type(words);

    await late.land(0, GUESS);

    expect(result.current).toMatchObject({ found: GUESS, words });
  });

  it('are those of the words searched, not of a guess that came after', async () => {
    const { late, result, type, search } = picker();
    type('Heat');
    search();
    await late.land(1, HEAT);

    await late.land(0, GUESS);

    expect(result.current).toMatchObject({ found: HEAT, words: 'Heat', searching: false });
  });

  it('are still being searched when only the guess failed', async () => {
    const { late, result, type, search } = picker();
    type('Heat');
    search();

    await late.fail(0, new Error('provider down'));

    expect(result.current).toMatchObject({ found: null, words: 'Heat', searching: true });
  });

  it('take the words of the guess when it is asked for again', async () => {
    const { late, result, search } = picker();
    search();

    await late.land(1, GUESS);

    expect(result.current).toMatchObject({ found: GUESS, words: 'Dune' });
  });
});
