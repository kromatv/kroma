// @vitest-environment jsdom

import { PersonDetail, PersonDetailResponse, TmdbCredit } from '@kromatv/client/media';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const personDetails = vi.hoisted(() =>
  vi.fn(async (_name: string): Promise<PersonDetailResponse> => ({
    name: '',
    person: null,
    credits: [],
  })),
);
const client = vi.hoisted(() => ({ current: { media: { person: personDetails } } }));
vi.mock('#tv/shared/navigation/router', () => ({ useClient: () => client.current }));

import { usePersonDetail } from './use-person-detail.hook';

const profile = (name: string, biography: string) =>
  PersonDetail.parse({ tmdbId: 1, name, biography, tmdbUrl: 'https://tmdb.test/1' });

const DENIS = profile('Denis Villeneuve', 'Born in Bécancour.');
const GRETA = profile('Greta Gerwig', 'Born in Sacramento.');
const DUNE = TmdbCredit.parse({ tmdbId: 438631, title: 'Dune', mediaType: 'movie' });

const answer = (person: PersonDetail | null, credits: TmdbCredit[] = []) =>
  PersonDetailResponse.parse({ name: person?.name ?? '', person, credits });

function pending() {
  const holder: { fire: ((value: PersonDetailResponse) => void) | null } = { fire: null };
  personDetails.mockImplementation(
    () =>
      new Promise<PersonDetailResponse>((resolve) => {
        holder.fire = resolve;
      }),
  );
  return holder;
}

beforeEach(() => {
  vi.clearAllMocks();
  client.current = { media: { person: personDetails } };
  personDetails.mockResolvedValue(answer(null));
});

describe('what it reports', () => {
  it('is nothing until the server answers', () => {
    personDetails.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => usePersonDetail('Denis Villeneuve'));

    expect(result.current).toEqual({ detail: null, credits: null });
  });

  it('is the biography and the filmography once they arrive', async () => {
    personDetails.mockResolvedValue(answer(DENIS, [DUNE]));

    const { result } = renderHook(() => usePersonDetail('Denis Villeneuve'));

    await waitFor(() => expect(result.current).toEqual({ detail: DENIS, credits: [DUNE] }));
  });

  it('asks about the name it was given', async () => {
    renderHook(() => usePersonDetail('Greta Gerwig'));

    await waitFor(() => expect(personDetails).toHaveBeenCalledWith('Greta Gerwig'));
  });

  it('has no profile and no credits when the server has nothing', async () => {
    personDetails.mockResolvedValue(PersonDetailResponse.parse({ name: 'Nobody' }));

    const { result } = renderHook(() => usePersonDetail('Nobody'));

    await waitFor(() => expect(result.current).toEqual({ detail: null, credits: [] }));
  });

  it('answers with no credits, and quietly, when the request fails', async () => {
    personDetails.mockRejectedValue(new Error('no TMDB key'));

    const { result } = renderHook(() => usePersonDetail('Denis Villeneuve'));

    await waitFor(() => expect(result.current).toEqual({ detail: null, credits: [] }));
  });
});

describe('walking from one person to another', () => {
  it('FORGETS the previous person immediately', async () => {
    personDetails.mockResolvedValue(answer(DENIS, [DUNE]));
    const { result, rerender } = renderHook(({ name }) => usePersonDetail(name), {
      initialProps: { name: 'Denis Villeneuve' },
    });
    await waitFor(() => expect(result.current.detail).toEqual(DENIS));

    personDetails.mockReturnValue(new Promise(() => undefined));
    rerender({ name: 'Greta Gerwig' });

    expect(result.current).toEqual({ detail: null, credits: null });
  });

  it('shows the new biography when it arrives', async () => {
    personDetails.mockResolvedValue(answer(DENIS));
    const { result, rerender } = renderHook(({ name }) => usePersonDetail(name), {
      initialProps: { name: 'Denis Villeneuve' },
    });
    await waitFor(() => expect(result.current.detail).toEqual(DENIS));

    personDetails.mockResolvedValue(answer(GRETA));
    rerender({ name: 'Greta Gerwig' });

    await waitFor(() => expect(result.current.detail).toEqual(GRETA));
  });

  it('does not answer for a person the user has left', async () => {
    const holder = pending();
    const { result, rerender } = renderHook(({ name }) => usePersonDetail(name), {
      initialProps: { name: 'Denis Villeneuve' },
    });
    await waitFor(() => expect(personDetails).toHaveBeenCalled());

    rerender({ name: 'Greta Gerwig' });
    holder.fire?.(answer(DENIS, [DUNE]));
    await Promise.resolve();

    expect(result.current).toEqual({ detail: null, credits: null });
  });

  it('asks again when the client changes', async () => {
    personDetails.mockResolvedValue(answer(DENIS));
    const { rerender } = renderHook(() => usePersonDetail('Denis Villeneuve'));
    await waitFor(() => expect(personDetails).toHaveBeenCalledOnce());

    client.current = { media: { person: personDetails } };
    rerender();

    await waitFor(() => expect(personDetails).toHaveBeenCalledTimes(2));
  });

  it('does not ask again on an ordinary re-render', async () => {
    personDetails.mockResolvedValue(answer(DENIS));
    const { rerender } = renderHook(() => usePersonDetail('Denis Villeneuve'));
    await waitFor(() => expect(personDetails).toHaveBeenCalledOnce());

    rerender();
    rerender();

    expect(personDetails).toHaveBeenCalledOnce();
  });

  it('writes nothing after the screen is gone', async () => {
    const holder = pending();
    const { result, unmount } = renderHook(() => usePersonDetail('Denis Villeneuve'));
    await waitFor(() => expect(personDetails).toHaveBeenCalled());

    unmount();
    holder.fire?.(answer(DENIS));
    await Promise.resolve();

    expect(result.current).toEqual({ detail: null, credits: null });
  });
});
