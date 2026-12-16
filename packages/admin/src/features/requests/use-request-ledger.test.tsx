// @vitest-environment jsdom
import { RequestId } from '@kromatv/client/requests';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { useRequestLedger } from '#admin/features/requests/use-request-ledger.hook';

const REQUEST = RequestId.parse('r1');

const LEDGER = {
  kind: 'movie',
  tmdbId: 438631,
  title: 'Dune',
  year: 2021,
  posterUrl: null,
  backdropUrl: null,
  overview: 'A noble family becomes embroiled in a war.',
  localId: null,
  today: '2026-12-11',
  coverage: { seasons: null, episodes: null },
  seasons: [],
  onDisk: false,
  airDate: '2021-10-22',
};

function stage(heard: string[]) {
  const client = answeringClient({ [`GET /requests/${REQUEST}/ledger`]: LEDGER }, heard);
  return function Stage({ children }: Readonly<{ children: ReactNode }>) {
    return <ConsoleStage client={client}>{children}</ConsoleStage>;
  };
}

describe('the admin console’s request ledger', () => {
  it('reads the core endpoint under the key the module shares', async () => {
    const heard: string[] = [];

    const { result } = renderHook(() => useRequestLedger({ id: REQUEST, enabled: true }), {
      wrapper: stage(heard),
    });

    await waitFor(() => expect(result.current.data?.overview).toBe(LEDGER.overview));
    expect(heard).toContain(`GET /requests/${REQUEST}/ledger`);
  });

  it('asks for nothing while the header card is not showing', () => {
    const heard: string[] = [];

    renderHook(() => useRequestLedger({ id: REQUEST, enabled: false }), {
      wrapper: stage(heard),
    });

    expect(heard).toEqual([]);
  });
});
