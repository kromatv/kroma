import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { filmCard, seriesCard } from './offline/catalogue.fixture';

vi.mock(
  '#mobile/lib/session',
  async () => (await import('#mobile/screens/title-screen.fixture')).sessionStub,
);

const { useGenreCatalogue } = await import('./genre-catalogue.hook');
const { phone, resetPhone } = await import('#mobile/screens/title-screen.fixture');

const FILMS = '/movies?view=card';
const SHOWS = '/shows?view=card';
const dune = filmCard('m1', 'Dune');
const dark = seriesCard('s1', 'Dark');

const noRetry = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function catalogue(queries = noRetry(), options?: Parameters<typeof useGenreCatalogue>[0]) {
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  return renderHook(() => useGenreCatalogue(options), { wrapper });
}

afterEach(resetPhone);

describe('useGenreCatalogue', () => {
  it('puts the films and the shows in one list', async () => {
    phone.answers[FILMS] = [dune];
    phone.answers[SHOWS] = [dark];

    const { result } = catalogue();

    await waitFor(() => expect(result.current.data).toEqual([dune, dark]));
    expect(phone.asked).toEqual([FILMS, SHOWS]);
  });

  it.each([
    ['movie', dune],
    ['show', dark],
  ] as const)('keeps one kind of title, %s', async (kind, kept) => {
    phone.answers[FILMS] = [dune];
    phone.answers[SHOWS] = [dark];

    const { result } = catalogue(noRetry(), { kind });

    await waitFor(() => expect(result.current.data).toEqual([kept]));
  });

  it('reads nothing the tabs have read already', () => {
    const { media } = phone.client.query;
    const queries = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
    queries.setQueryData(media.movieCards().queryKey, [dune]);
    queries.setQueryData(media.showCards().queryKey, [dark]);

    const { result } = catalogue(queries);

    expect(result.current.data).toEqual([dune, dark]);
    expect(phone.asked).toEqual([]);
  });

  it('has no list while one of the two is on its way', async () => {
    phone.answers[FILMS] = [dune];
    phone.answers[SHOWS] = new Promise(() => undefined);

    const { result } = catalogue();
    await waitFor(() => expect(phone.asked).toHaveLength(2));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(result.current).toMatchObject({
      data: undefined,
      isError: false,
      fetchStatus: 'fetching',
    });
  });

  it.each([
    ['films', SHOWS],
    ['shows', FILMS],
  ])('fails when the %s do, and asks for both again', async (_which, answered) => {
    phone.answers[answered] = [];
    const { result } = catalogue();
    await waitFor(() => expect(result.current.isError).toBe(true));
    const failed = result.current;
    phone.answers[FILMS] = [dune];
    phone.answers[SHOWS] = [dark];

    await act(async () => {
      await failed.refetch();
    });

    await waitFor(() => expect(result.current.data).toEqual([dune, dark]));
    expect(failed.data).toBeUndefined();
  });

  it('asks for nothing while it is not enabled', () => {
    const { result } = catalogue(noRetry(), { enabled: false });

    expect(phone.asked).toEqual([]);
    expect(result.current).toMatchObject({ data: undefined, fetchStatus: 'idle' });
  });
});
