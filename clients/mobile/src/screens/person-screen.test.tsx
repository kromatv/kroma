import type { PersonDetailResponse } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonScreen } from './person-screen.component';

const server = vi.hoisted(() => ({ people: vi.fn(), person: vi.fn() }));

vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      media: {
        people: (name: string) => ({
          queryKey: ['people', name],
          queryFn: () => server.people(name),
        }),
        person: (name: string) => ({
          queryKey: ['person', name],
          queryFn: () => server.person(name),
        }),
      },
    },
  }),
}));
vi.mock('#mobile/components/unanswered-page.component', () => ({
  UnansweredPage: ({ title }: { title?: string }) => <p>{`waiting for "${title}"`}</p>,
}));
vi.mock('#mobile/components/person-filmography.component', () => ({
  PersonFilmography: (shown: {
    person: string;
    detail: PersonDetailResponse['person'] | null;
    credits: unknown[] | null;
  }) => (
    <p>{`${shown.person}, ${shown.detail?.name ?? 'no biography'}, ${shown.credits?.length ?? 'no'} credits`}</p>
  ),
}));

const never = () => new Promise(() => undefined);

const open = (name: string) =>
  act(async () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PersonScreen name={name} />
      </QueryClientProvider>,
    ),
  );

beforeEach(() => {
  server.people.mockResolvedValue({ name: 'Denis Villeneuve', results: [] });
  server.person.mockReturnValue(never());
});

describe('the page of a person', () => {
  it('asks for the name a link carries, and shows the library before the biography', async () => {
    await open('Denis%20Villeneuve');

    expect(await screen.findByText('Denis Villeneuve, no biography, no credits')).toBeTruthy();
    expect(server.people).toHaveBeenCalledExactlyOnceWith('Denis Villeneuve');
  });

  it('adds what the provider knows of them', async () => {
    server.person.mockResolvedValue({ person: { name: 'Denis V.' }, credits: [{}] });

    await open('137427');

    expect(await screen.findByText('Denis Villeneuve, Denis V., 1 credits')).toBeTruthy();
  });

  it.each([
    ['Denis Villeneuve', 'waiting for "Denis Villeneuve"'],
    ['137427', 'waiting for ""'],
  ])('waits under the name in %s, never under an id', async (name, waiting) => {
    server.people.mockReturnValue(never());

    await open(name);

    expect(screen.getByText(waiting)).toBeTruthy();
  });
});
