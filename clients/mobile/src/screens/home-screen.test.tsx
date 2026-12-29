import type { HeroCarouselProps } from '@kromatv/app';
import type { ContinueItem } from '@kromatv/client/media';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { film } from '#mobile/components/cast/television.fixture';
import { showEntry } from '#mobile/lib/home-entry.fixture';
import type { TitleFilter } from '#mobile/lib/home-filter';
import { HOME_LAYOUTS, type HomeRow } from '#mobile/lib/home-sections';

const recheck = vi.hoisted(() => vi.fn());

interface RefreshProps {
  refreshing: boolean;
  onRefresh: () => void;
  children: ReactNode;
}

function RefreshControl({ onRefresh, children }: Readonly<RefreshProps>) {
  return (
    <>
      <button type="button" onClick={onRefresh}>
        pull
      </button>
      {children}
    </>
  );
}

vi.mock('react-native', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-native')>()),
  RefreshControl,
}));
vi.mock('@kromatv/app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/app')>()),
  ContinueTitles: ({ entries }: Readonly<{ entries: ContinueItem[] }>) =>
    entries.length > 0 ? <p>{`resume ${entries.length}`}</p> : null,
  HeroCarousel: ({ entries }: Readonly<Pick<HeroCarouselProps, 'entries'>>) => (
    <p>{`featured ${entries.length}`}</p>
  ),
}));
vi.mock('#mobile/components/home-filter-chips.component', () => ({
  HomeFilterChips: ({ onFilter }: Readonly<{ onFilter: (filter: TitleFilter) => void }>) => (
    <button type="button" onClick={() => onFilter('show')}>
      shows only
    </button>
  ),
}));
vi.mock('#mobile/components/home/home-header.component', () => ({ HomeHeader: () => null }));
vi.mock('#mobile/components/home/home-section.component', () => ({
  HomeSection: ({ row }: Readonly<{ row: HomeRow }>) => <p>{`section ${row.id}`}</p>,
}));
vi.mock('#mobile/components/home/my-list-rail.component', () => ({
  MyListRail: ({ filter }: Readonly<{ filter: TitleFilter }>) => <p>{`my list ${filter}`}</p>,
}));
vi.mock('#mobile/components/home/rooms-now-rail.component', () => ({ RoomsNowRail: () => null }));
vi.mock('#mobile/player/ahead/ready-to-play.component', () => ({
  ReadyToPlay: ({ id }: Readonly<{ id: string }>) => <span>{`${id} got ready`}</span>,
}));
vi.mock('#mobile/components/ui', () => ({
  Loading: ({ label }: Readonly<{ label: string }>) => <p>{label}</p>,
  SectionTitle: ({ children }: Readonly<{ children: string }>) => <h2>{children}</h2>,
}));
vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/title-screen.fixture')).i18nStub,
);
vi.mock('#mobile/lib/offline/offline', () => ({
  useRecheckServer: () => recheck,
  useServerReachable: () => true,
}));
vi.mock(
  '#mobile/lib/session',
  async () => (await import('#mobile/screens/title-screen.fixture')).sessionStub,
);
vi.mock(
  'expo-router',
  async () => (await import('#mobile/screens/title-screen.fixture')).routerStub,
);

const { default: Home } = await import('./home-screen.component');
const { openPage, phone, resetPhone } = await import('#mobile/screens/title-screen.fixture');

const CLOCK = 0 - new Date().getTimezoneOffset();
const HOME = `/home?view=card&layouts=${HOME_LAYOUTS.join('%2C')}&utcOffset=${CLOCK}`;
const FILM = { type: 'movie', item: film() };

const section = (id: string, layout: string, items: object[] = [FILM]) => ({
  id,
  title: id,
  layout,
  notes: {},
  items,
});

const resumeOf = (item: object) => ({
  item,
  positionMs: 1000,
  durationMs: 9000,
  updatedAt: '2026-01-01T00:00:00Z',
});

function served(home: object[], rest: Record<string, unknown> = {}) {
  Object.assign(phone.answers, { [HOME]: home, '/my-list': [], '/continue': [], ...rest });
  openPage(<Home />);
}

const shown = () => screen.getAllByRole('paragraph').map((line) => line.textContent);

afterEach(() => {
  resetPhone();
});

describe('Home', () => {
  it('waits for the server to lay it out', () => {
    served([]);

    expect(shown()).toEqual(['common.loading']);
  });

  it('says the server gave none', async () => {
    openPage(<Home />);

    expect(await screen.findByText('error.serverBody')).toBeTruthy();
  });

  it('opens on the hero, then what is left to finish, then the other sections', async () => {
    served([section('recent', 'rail'), section('top', 'hero'), section('my-list', 'rail')], {
      '/continue': [resumeOf(film())],
    });

    expect(await screen.findByText('resume 1')).toBeTruthy();
    expect(shown()).toEqual(['featured 1', 'resume 1', 'section recent', 'section my-list']);
    expect(phone.asked).not.toContain('/home/featured');
  });

  it('has the title watched last got ready to go on, once it is drawn', async () => {
    const [last, before] = [film(), { ...film(), id: 'before' }];
    served([section('recent', 'rail')], { '/continue': [resumeOf(last), resumeOf(before)] });
    await screen.findByText('resume 2');

    expect(await screen.findByText(`${last.id} got ready`)).toBeTruthy();
    expect(screen.queryByText('before got ready')).toBeNull();
  });

  it('stands in for what an older server leaves out', async () => {
    served([section('recent', 'rail')], { '/home/featured': FILM });

    expect(await screen.findByText('featured 1')).toBeTruthy();
    expect(shown()).toEqual(['featured 1', 'my list null', 'section recent']);
  });

  it('keeps to one type of title', async () => {
    served([section('recent', 'rail'), section('series', 'rail', [showEntry('dark')])], {
      '/home/featured': FILM,
      '/continue': [resumeOf(film())],
    });
    await screen.findByText('featured 1');

    fireEvent.click(screen.getByText('shows only'));

    expect(shown()).toEqual(['my list show', 'section series']);
  });

  it.each([
    ['a server that lays its hero', [section('top', 'hero')], [HOME, '/continue']],
    ['an older one', [section('recent', 'rail')], [HOME, '/continue', '/home/featured']],
  ])('asks %s for everything again on a pull', async (_server, home, asked) => {
    served(home, { '/home/featured': FILM });
    await screen.findByText(/^(featured|section)/);
    await waitFor(() => expect(phone.asked).toEqual(expect.arrayContaining(asked)));
    phone.asked.length = 0;

    await act(async () => fireEvent.click(screen.getByText('pull')));

    expect(recheck).toHaveBeenCalledOnce();
    expect(phone.asked).toHaveLength(asked.length);
    expect(phone.asked).toEqual(expect.arrayContaining(asked));
  });
});
