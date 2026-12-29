import type { HeroCarouselProps } from '@kromatv/app';
import { entryId } from '@kromatv/core';
import { FlagsProvider } from '@kromatv/core/react';
import { I18nProvider } from '@kromatv/ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { announce, openedSockets } from '#web/shared/lib/events/event-socket.fixture';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const session = vi.hoisted(() => ({ signedIn: true, newLayouts: false }));

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ ready: true, user: session.signedIn ? { id: 'u1' } : null }),
}));
vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  HeroCarousel: ({ entries }: HeroCarouselProps) => (
    <p>{`hero ${entries.map(({ entry }) => entryId(entry)).join(' ')}`}</p>
  ),
  HomeOpening: ({ entries }: HeroCarouselProps) => <p>{`opening on ${entries.length}`}</p>,
  HeroSkeleton: () => <p>hero pending</p>,
}));
vi.mock('#web/features/catalog/home/continue-row.component', () => ({
  ContinueRow: () => <p>continue</p>,
}));
vi.mock('#web/features/together/rooms-row.component', () => ({
  RoomsRow: () => <p>rooms</p>,
}));
vi.mock('#web/features/catalog/home/home-sections.component', () => ({
  HomeSections: () => <p>sections</p>,
  SectionsSkeleton: () => <p>sections pending</p>,
}));

import { Route } from './_app.index';

const art = { posterFor: () => '/poster', showPosterFor: () => '/poster', backdropFor: () => null };

const show = (id: string) => ({
  type: 'show',
  show: {
    id,
    title: id,
    year: null,
    library: 'lib',
    video: null,
    addedAt: 't',
    seasonCount: 1,
    episodeCount: 1,
  },
});

const section = (id: string, layout: string, items: unknown[]) => ({
  id,
  title: id,
  layout,
  items,
  notes: {},
});

afterEach(() => {
  session.signedIn = true;
  session.newLayouts = false;
});

async function mount(
  home: unknown[] | Promise<never>,
  media: { featured?: () => Promise<unknown>; movieCards?: () => Promise<unknown> } = {},
  credentials: { sessionToken?: string } = {},
) {
  const fetched = vi.fn(async () => Response.json(await home));
  vi.stubGlobal('fetch', fetched);
  const runtime = createWebTestRuntime({
    ...credentials,
    media: {
      showCards: async () => [],
      movieCards: async () => [],
      featured: async () => null,
      artwork: art,
      ...media,
    },
  });
  const Page = Route.options.component as ComponentType;
  await act(async () => {
    render(
      <WebRuntimeProvider value={runtime}>
        <QueryClientProvider client={runtime.queryClient}>
          <I18nProvider locale="en">
            <FlagsProvider value={{ newLayouts: session.newLayouts }}>
              <Page />
            </FlagsProvider>
          </I18nProvider>
        </QueryClientProvider>
      </WebRuntimeProvider>,
    );
  });
  return fetched;
}

it('draws the continue row while the home is still on its way', async () => {
  await mount(new Promise<never>(() => undefined));

  expect(screen.getByText('hero pending')).toBeTruthy();
  expect(screen.getByText('continue')).toBeTruthy();
});

it('puts the rooms watched together right under the hero, above the continue row', async () => {
  await mount(new Promise<never>(() => undefined));

  expect(document.body.textContent).toBe('hero pendingroomscontinuesections');
});

it('opens on the hero the server sent', async () => {
  await mount([section('hero', 'hero', [show('s1'), show('s2')]), section('recent', 'rail', [])]);

  expect(await screen.findByText('hero s1 s2')).toBeTruthy();
  expect(await screen.findByText('sections')).toBeTruthy();
});

it('opens on a slideshow for an account that has the new layouts, and asks for them', async () => {
  session.newLayouts = true;

  const fetched = await mount([section('hero', 'hero', [show('s1'), show('s2')])]);

  expect(await screen.findByText('opening on 2')).toBeTruthy();
  expect(fetched.mock.calls.flat().map(String)).toContainEqual(expect.stringContaining('shelf'));
});

it('falls back to the pick of the day for a server that sends no hero', async () => {
  await mount([section('recent', 'rail', [show('s1')])], {
    featured: async () => ({ type: 'show', show: { id: 's9' } }),
  });

  expect(await screen.findByText('hero s9')).toBeTruthy();
});

it('falls back to the first movie when the server has no pick either', async () => {
  await mount([], { movieCards: async () => [{ id: 'm1' }, { id: 'm2' }] });

  expect(await screen.findByText('hero m1')).toBeTruthy();
});

it('says the library is empty when there is nothing at all to show', async () => {
  await mount([]);

  expect(await screen.findByText('Your library is empty.')).toBeTruthy();
});

it('asks for nothing of the home before somebody is signed in', async () => {
  session.signedIn = false;

  const fetched = await mount([]);

  expect(screen.getByText('hero pending')).toBeTruthy();
  expect(screen.getByText('sections pending')).toBeTruthy();
  expect(fetched).not.toHaveBeenCalled();
});

it('replaces the empty library with the first title a scan found, without a reload', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const sockets = openedSockets();
  const movies: unknown[] = [];
  await mount([], { movieCards: async () => movies }, { sessionToken: 'bearer' });
  expect(await screen.findByText('Your library is empty.')).toBeTruthy();

  movies.push({ id: 'm1' });
  announce(sockets[0], { type: 'scan.completed', items: 1, shows: 0, libraries: 1 });
  await act(() => vi.advanceTimersByTimeAsync(2500));

  expect(await screen.findByText('hero m1')).toBeTruthy();
  expect(screen.queryByText('Your library is empty.')).toBeNull();
});
