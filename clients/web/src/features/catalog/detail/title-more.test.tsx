import { ShowDetail } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, type Mock, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { build } from '#web/shared/lib/catalog/title-view.fixture';
import { TitleMore } from './title-more.component';
import type { ModuleEntry } from './use-module-entries.hook';

interface Seen {
  trailer: null | { label: string; open: () => void };
  follow: null | { icon: 'radar'; label: string; open: () => void };
  playOnTv: null | (() => Promise<void>);
  manage: Mock<(title: unknown) => null | { treatments: null; submenu: ReactNode }>;
  modules: Mock<(kind: string, localId: unknown) => ModuleEntry[]>;
  sharePage: Mock<(path: string) => Promise<void>>;
}

const seen = vi.hoisted((): Seen => ({
  trailer: null,
  follow: null,
  playOnTv: null,
  manage: vi.fn(() => null),
  modules: vi.fn(() => []),
  sharePage: vi.fn(async () => undefined),
}));

vi.mock('#web/features/catalog/detail/use-trailer.hook', () => ({
  useTrailer: () => seen.trailer,
}));
vi.mock('#web/features/catalog/detail/use-follow.hook', () => ({ useFollow: () => seen.follow }));
vi.mock('#web/shared/ui/cast/play-on-tv.hook', () => ({ usePlayOnTv: () => seen.playOnTv }));
vi.mock('#web/shared/lib/device/use-share-page.hook', () => ({
  useSharePage: () => seen.sharePage,
}));
vi.mock('#web/features/catalog/detail/use-title-manage.hook', () => ({
  useTitleManage: seen.manage,
}));
vi.mock('#web/features/catalog/detail/use-module-entries.hook', () => ({
  useModuleEntries: seen.modules,
}));

const inputHost = createInputTestHost();

const episode = (season: number) =>
  mediaItem({ id: `e${season}`, kind: 'episode', season, episode: 1 });

const series = build({
  source: 'show',
  detail: ShowDetail.parse({
    show: {
      id: 'sh1',
      title: 'Severance',
      year: 2022,
      library: 'lib',
      video: null,
      addedAt: '2026-01-01T00:00:00Z',
      metadata: {
        provider: 'tmdb',
        tmdbId: 95396,
        title: 'Severance',
        overview: null,
        genres: [],
        tmdbUrl: 'https://www.themoviedb.org/tv/95396',
      },
      seasonCount: 3,
      episodeCount: 2,
    },
    seasons: [
      { number: 1, episodes: [episode(1)] },
      { number: 2, episodes: [] },
      {
        number: 3,
        name: 'Hello, Ms. Cobel',
        overview: 'Mark looks for Gemma.',
        episodes: [episode(3)],
      },
    ],
  }),
  similarShows: [],
  upNext: null,
  discover: null,
});

beforeEach(() => {
  seen.trailer = null;
  seen.follow = null;
  seen.playOnTv = null;
  seen.manage.mockReset().mockReturnValue(null);
  seen.modules.mockReset().mockReturnValue([]);
  seen.sharePage.mockClear();
});

function more(props: Partial<Parameters<typeof TitleMore>[0]> = {}) {
  inputHost.render(
    <I18nProvider locale="en">
      <KitProvider>
        <TitleMore view={series} localId="sh1" {...props} />
      </KitProvider>
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
}

const entries = () => screen.queryAllByRole('menuitem').map((row) => row.textContent);

it('holds the trailer, the television, watched, follow, share and report, in that order', () => {
  seen.trailer = { label: 'Trailer', open: vi.fn() };
  seen.playOnTv = vi.fn(async () => undefined);
  seen.follow = { icon: 'radar', label: 'Follow', open: vi.fn() };

  more({ watched: { on: false, toggle: vi.fn() }, onReport: vi.fn() });

  expect(entries()).toEqual([
    'Trailer',
    'Play on TV',
    'Mark as watched',
    'Follow',
    'Share',
    'Report a problem',
  ]);
});

it('lays what the modules add after the report, before Manage', () => {
  const pin = vi.fn();
  seen.modules.mockReturnValue([
    { key: 'module:tv.kroma.notes:pin', icon: 'pin', label: 'Pin', onSelect: pin },
  ]);

  more({ onReport: vi.fn() });
  const listed = entries();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Pin' }));

  expect(listed).toEqual(['Share', 'Report a problem', 'Pin']);
  expect(seen.modules).toHaveBeenCalledWith('show', 'sh1');
  expect(pin).toHaveBeenCalled();
});

it('leaves out what cannot do anything for this title', () => {
  more({ localId: null, watched: { on: true, toggle: vi.fn() } });

  expect(entries()).toEqual(['Mark as unwatched']);
});

it('shares the page of the title on this server', () => {
  more();

  fireEvent.click(screen.getByRole('menuitem', { name: 'Share' }));

  expect(seen.sharePage).toHaveBeenCalledExactlyOnceWith('/shows/sh1');
});

it('runs the entry picked', () => {
  const toggle = vi.fn();
  const onReport = vi.fn();
  more({ watched: { on: false, toggle }, onReport });

  fireEvent.click(screen.getByRole('menuitem', { name: 'Report a problem' }));

  expect(onReport).toHaveBeenCalled();
  expect(toggle).not.toHaveBeenCalled();
});

it('asks Manage about a series on disk with the seasons that have episodes', () => {
  more();

  expect(seen.manage).toHaveBeenCalledWith({
    kind: 'show',
    id: 'sh1',
    title: 'Severance',
    shown: series,
    seasons: [
      { number: 1, name: null, overview: null },
      { number: 3, name: 'Hello, Ms. Cobel', overview: 'Mark looks for Gemma.' },
    ],
  });
});

it('asks Manage about nothing for a title not on disk', () => {
  more({ localId: null });

  expect(seen.manage).toHaveBeenCalledWith(null);
});
