// @vitest-environment jsdom

import { moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NamingView, SampleNames } from './api.gen';
import { lateAnswers } from './late-answers.fixture';
import { useNamingDraft } from './use-naming-draft.hook';

const api = vi.hoisted(() => ({ namingSample: vi.fn() }));

vi.mock('./api.hook', () => ({ useTorrentsApi: () => api }));

const STORED: NamingView = {
  templates: {
    case: 'default',
    movieFolder: '{Movie Title}',
    movieFile: '{Movie Title}',
    seriesFolder: '{Series Title}',
    seasonFolder: 'Season {season:00}',
    episodeFile: '{Series Title}',
  },
  sample: { movie: 'Dune', episode: 'Severance' },
};
const LOWER = { movie: 'dune', episode: 'severance' };
const UPPER = { movie: 'DUNE', episode: 'SEVERANCE' };

function draft() {
  const late = lateAnswers<SampleNames>();
  api.namingSample.mockImplementation(late.ask);
  const { result } = renderHook(() => useNamingDraft(STORED), moduleHost());
  const settleOn = async (letters: string) => {
    act(() => result.current.edit('case', letters));
    await act(() => vi.advanceTimersByTimeAsync(250));
  };
  return { late, result, settleOn };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('keeps the sample of the last edit when an older one comes after it', async () => {
  const { late, result, settleOn } = draft();
  await settleOn('lower');
  await settleOn('upper');
  await late.land(1, UPPER);

  await late.land(0, LOWER);

  expect(result.current.sample).toEqual(UPPER);
});

it('keeps the sample on screen until the last edit has its own', async () => {
  const { late, result, settleOn } = draft();
  await settleOn('lower');
  await settleOn('upper');

  await late.land(0, LOWER);

  expect(result.current.sample).toEqual(STORED.sample);
});
