// @vitest-environment jsdom

import type { ManualSearchView } from '@kromatv/module-acquisition/schemas';
import { moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { UNSETTLED_TARGET } from './grab-target';
import { lateAnswers } from './late-answers.fixture';
import { aRelease } from './manual-grab.fixture';
import { useIndexerSearch } from './use-indexer-search.hook';

const api = vi.hoisted(() => ({ search: vi.fn() }));

vi.mock('@kromatv/module-acquisition/api', () => ({ useAcquisitionApi: () => api }));

const found = (title: string): ManualSearchView => ({
  releases: [aRelease({ title })],
  indexers: [],
});

it('keeps what the last search found when the one before answers after it', async () => {
  const late = lateAnswers<ManualSearchView>();
  api.search.mockImplementation(late.ask);
  const { result } = renderHook(() => useIndexerSearch(UNSETTLED_TARGET), moduleHost());
  for (const words of ['dune', 'heat']) {
    act(() => result.current.setQuery(words));
    act(() => result.current.onSearch());
  }

  await late.land(1, found('Heat'));
  await late.land(0, found('Dune'));

  expect(result.current.results).toEqual([aRelease({ title: 'Heat' })]);
  expect(result.current.searching).toBe(false);
});
