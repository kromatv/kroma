// @vitest-environment jsdom

import { ShowId } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider, Menu } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { type ManagedSeason, type ManagedTitle, useTitleManage } from './use-title-manage.hook';

const seen = vi.hoisted(() => ({
  permissions: Array.of<string>(),
  pipeline: { item: vi.fn(), show: vi.fn(), reprocessSubject: vi.fn() },
  rematch: vi.fn(),
  artwork: vi.fn(),
  info: vi.fn(),
  details: vi.fn(),
}));

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ user: { permissions: seen.permissions }, client: { pipeline: seen.pipeline } }),
}));
vi.mock('#web/features/catalog/rematch/rematch-dialog.component', () => ({
  RematchDialog: { call: seen.rematch },
}));
vi.mock('#web/features/catalog/artwork/artwork-dialog.component', () => ({
  ArtworkDialog: { call: seen.artwork },
}));
vi.mock('#web/features/catalog/title-info/title-info-dialog.component', () => ({
  TitleInfoDialog: { call: seen.info },
}));
vi.mock('#web/shared/ui/media/media-info-modal.component', () => ({
  MediaInfoModal: { call: seen.details },
}));

const inputHost = createInputTestHost();
const SHOWN = {
  title: 'Heat',
  originalTitle: null,
  tagline: null,
  directors: [],
  cast: [],
  studios: [],
  countries: [],
  tags: [],
  originalLanguage: null,
  runtimeMin: null,
  ageRating: null,
  year: 1995,
  overview: null,
  genres: ['Crime'],
  poster: '/api/images/heat.webp',
  backdrop: null,
};
const SEASONS = [
  { number: 1, name: null, overview: null },
  { number: 2, name: 'Book Two: Earth', overview: 'Aang looks for an earthbender.' },
];
const TREATMENTS = [
  { key: 'probe', status: 'done' },
  { key: 'markers', status: 'running' },
  { key: 'embed', status: 'failed', error: 'model missing' },
];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

type Setup = { kind: 'item' | 'show'; permissions: string[]; seasons?: ManagedSeason[] };

function More(title: ManagedTitle) {
  const manage = useTitleManage(title);
  return (
    <Menu.Root label="More">
      <Menu.Trigger label="More" />
      <Menu.Item onSelect={() => undefined}>Report</Menu.Item>
      {manage?.submenu}
    </Menu.Root>
  );
}

function show({ kind, permissions, seasons = [] }: Setup) {
  seen.permissions = permissions;
  seen.pipeline.item.mockResolvedValue({ treatments: TREATMENTS });
  seen.pipeline.show.mockResolvedValue({ treatments: TREATMENTS });
  const runtime = createWebTestRuntime({});
  const queries = new QueryClient();
  const invalidate = vi.spyOn(queries, 'invalidateQueries');
  inputHost.render(
    <QueryClientProvider client={queries}>
      <WebRuntimeProvider value={runtime}>
        <I18nProvider locale="en">
          <KitProvider>
            <More kind={kind} id="m1" title="Heat" shown={SHOWN} seasons={seasons} />
          </KitProvider>
        </I18nProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>,
  );
  return { runtime, invalidate };
}

async function pick(entry?: string, inside?: string) {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  inputHost.clearPressGuard();
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Manage' }));
  if (entry) {
    inputHost.clearPressGuard();
    fireEvent.click(await screen.findByRole('menuitem', { name: entry }));
  }
  if (inside) {
    inputHost.clearPressGuard();
    fireEvent.click(await screen.findByRole('menuitem', { name: inside }));
  }
}

const OUTER = new Set(['Report', 'Manage']);

const entries = () =>
  screen
    .queryAllByRole('menuitem')
    .map((row) => row.textContent)
    .filter((name) => !OUTER.has(name ?? ''));

it('offers the text, the artwork and the match to someone who manages the library alone', async () => {
  show({ kind: 'item', permissions: ['library.manage'] });

  await pick();

  expect(entries()).toEqual(['Edit info', 'Edit artwork', 'Fix the match']);
  expect(seen.pipeline.item).not.toHaveBeenCalled();
});

it('adds the treatments, a reprocess and the media details of a film for an admin', async () => {
  show({ kind: 'item', permissions: ['library.manage', 'settings.manage'] });

  await pick();

  expect(await screen.findByText('Failed · model missing')).toBeTruthy();
  expect(screen.getByText('Treatments')).toBeTruthy();
  expect(screen.getByText('Markers')).toBeTruthy();
  expect(entries()).toEqual([
    'Edit info',
    'Edit artwork',
    'Fix the match',
    'Reprocess',
    'Media details',
  ]);
});

it('offers only a reprocess to an admin on a show they cannot edit', async () => {
  show({ kind: 'show', permissions: ['settings.manage'] });

  await pick();

  expect(entries()).toEqual(['Reprocess']);
  await waitFor(() => expect(seen.pipeline.show).toHaveBeenCalledWith('m1'));
});

it('adds no Manage entry for someone who cannot manage the title', async () => {
  show({ kind: 'item', permissions: [] });

  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name: 'More' }));

  expect(await screen.findByRole('menuitem', { name: 'Report' })).toBeTruthy();
  expect(screen.queryByRole('menuitem', { name: 'Manage' })).toBeNull();
});

it.each(['item', 'show'] as const)('sends a %s through the pipeline again', async (kind) => {
  seen.pipeline.reprocessSubject.mockResolvedValue(undefined);
  show({ kind, permissions: ['settings.manage'] });

  await pick('Reprocess');

  expect(seen.pipeline.reprocessSubject).toHaveBeenCalledWith(kind, 'm1');
});

it('reads the treatments again only once a new match was applied', async () => {
  seen.rematch.mockResolvedValueOnce('dismissed').mockResolvedValueOnce('applied');
  const { invalidate } = show({ kind: 'show', permissions: ['library.manage'] });
  const treatments = { queryKey: ['treatments', 'show', 'm1'] };

  await pick('Fix the match');
  await waitFor(() => expect(seen.rematch).toHaveBeenCalledTimes(1));
  await pick('Fix the match');

  await waitFor(() => expect(invalidate).toHaveBeenCalledWith(treatments), { timeout: 3000 });
  expect(invalidate).toHaveBeenCalledTimes(1);
  expect(seen.rematch).toHaveBeenCalledWith({ kind: 'show', id: 'm1', title: 'Heat' });
});

it('opens the title to writing by hand when the person asks from the match', async () => {
  seen.rematch.mockResolvedValue('edit');
  show({ kind: 'item', permissions: ['library.manage'] });

  await pick('Fix the match');

  await waitFor(() =>
    expect(seen.info).toHaveBeenCalledWith({ kind: 'item', id: 'm1', title: 'Heat' }),
  );
});

it.each([
  ['Edit info', () => seen.info],
  ['Edit artwork', () => seen.artwork],
])('opens %s for the title', async (entry, dialog) => {
  show({ kind: 'item', permissions: ['library.manage'] });

  await pick(entry);

  expect(dialog()).toHaveBeenCalledWith({ kind: 'item', id: 'm1', title: 'Heat', shown: SHOWN });
});

it('opens the media details of a film', async () => {
  show({ kind: 'item', permissions: ['settings.manage'] });

  await pick('Media details');

  expect(seen.details).toHaveBeenCalledWith({ id: 'm1', title: 'Heat' });
});

it('opens the poster of a season and reloads the show once closed', async () => {
  seen.artwork.mockResolvedValue(undefined);
  const { runtime, invalidate } = show({
    kind: 'show',
    permissions: ['library.manage'],
    seasons: SEASONS,
  });

  await pick('Edit season poster', 'Season 1');

  expect(seen.artwork).toHaveBeenCalledWith({
    kind: 'season',
    id: 'm1:1',
    title: 'Heat · Season 1',
    roles: ['poster'],
  });
  const reloaded = runtime.queries.catalogQueries.show(ShowId.parse('m1'));
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: reloaded.queryKey }));
});

it('opens the name and summary of a season as its page shows them and reloads the show once closed', async () => {
  seen.info.mockResolvedValue(undefined);
  const { runtime, invalidate } = show({
    kind: 'show',
    permissions: ['library.manage'],
    seasons: SEASONS,
  });

  await pick('Edit season info', 'Season 2 · Book Two: Earth');

  expect(seen.info).toHaveBeenCalledWith({
    kind: 'season',
    id: 'm1:2',
    title: 'Heat · Book Two: Earth',
    shown: expect.objectContaining({
      title: 'Book Two: Earth',
      overview: 'Aang looks for an earthbender.',
    }),
  });
  const reloaded = runtime.queries.catalogQueries.show(ShowId.parse('m1'));
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: reloaded.queryKey }));
});
