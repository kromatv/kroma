// @vitest-environment jsdom

import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NamingView } from './api.gen';
import { useNamingDraft } from './use-naming-draft.hook';

const SAMPLE = 'POST /organize/sample';
const SAVE = 'PUT /organize/naming';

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

function draft(answers: Answers = {}) {
  const host = moduleHost({ [SAVE]: null, ...answers });
  const { result } = renderHook(() => useNamingDraft(STORED), host);
  return { host, result };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the naming templates being edited', () => {
  it('asks for no sample while they are the stored ones', async () => {
    const { host, result } = draft();

    await wait(1000);

    expect(host.requests).toEqual([]);
    expect(result.current.sample).toEqual(STORED.sample);
  });

  it('asks for a sample a moment after the last edit', async () => {
    const { host, result } = draft({ [SAMPLE]: { movie: 'dune', episode: 'severance' } });

    act(() => result.current.edit('case', 'lower'));
    await wait(200);
    const early = host.requests.length;
    await wait(50);

    expect(early).toBe(0);
    expect(host.requests).toEqual([
      { route: SAMPLE, body: { ...STORED.templates, case: 'lower' } },
    ]);
    expect(result.current.sample).toEqual({ movie: 'dune', episode: 'severance' });
  });

  it('says they are saved for a moment only', async () => {
    const { result } = draft();

    await act(() => result.current.save());
    const justSaved = result.current.saved;
    await wait(2499);
    const stillSaved = result.current.saved;
    await wait(1);

    expect([justSaved, stillSaved, result.current.saved]).toEqual([true, true, false]);
  });
});
