import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { MediaItem, Season, Show } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { I18nProvider } from '@kromatv/ui';
import { fireEvent, screen } from '@testing-library/react';
import type { QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import { episode, filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';
import { answerLater, openPage, phone, resetPhone } from './title-screen.fixture';

vi.mock('expo-router', async () => (await import('./title-screen.fixture')).routerStub);
vi.mock('#mobile/lib/i18n', async () => (await import('./title-screen.fixture')).i18nStub);
vi.mock('#mobile/lib/session', async () => (await import('./title-screen.fixture')).sessionStub);
vi.mock(
  '#mobile/lib/downloads',
  async () => (await import('./title-screen.fixture')).downloadsStub,
);
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => true,
  useRecheckServer: () => vi.fn(),
}));
vi.mock('react-native-worklets', () => ({ scheduleOnRN: (run: () => void) => run() }));
vi.mock('#mobile/lib/share-page.hook', () => ({ useSharePage: () => vi.fn() }));
vi.mock('#mobile/lib/play.hook', async () => (await import('./title-screen.fixture')).playStub);
vi.mock(
  '#mobile/player/ahead/ready-to-play.component',
  async () => (await import('./title-screen.fixture')).readyToPlayStub,
);
vi.mock('#mobile/components/online-only.component', () => ({ OnlineOnly: () => null }));
vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: { children: (hold: undefined) => ReactNode }) => children(undefined),
}));

const { default: ItemRoute } = await import('../app/(app)/item/[id]');
const { default: ShowRoute } = await import('../app/(app)/show/[id]');

const ON = { newTitlePages: true };
const PLATFORM = testPlatform({ client: phone.client });

const open = (page: ReactNode, hold?: (queries: QueryClient) => void) =>
  openPage(
    <I18nProvider locale="en">
      <FlagsProvider value={ON}>
        <AppPlatformContext value={PLATFORM}>{page}</AppPlatformContext>
      </FlagsProvider>
    </I18nProvider>,
    hold,
  );

const facts = {
  provider: 'tmdb',
  tmdbUrl: '',
  tagline: 'A Los Angeles crime saga.',
  overview: 'A crew of thieves plans one last job.',
  genres: ['Crime'],
  cast: [{ name: 'Al Pacino', character: 'Vincent', profileUrl: '/pacino.jpg' }],
  crew: [{ name: 'Michael Mann', job: 'Director', profileUrl: null }],
};

const film = (id: string, title: string) =>
  MediaItem.parse({
    ...movie([]),
    id,
    durationMs: 10_200_000,
    metadata: { ...facts, tmdbId: 949, title },
  });

const severance = Show.parse({
  ...seriesCard('s1', 'Severance'),
  metadata: { ...facts, tmdbId: 95_396, title: 'Severance' },
});

const season = (number: number) =>
  Season.parse({ number, episodes: [episode('s1', number, 1), episode('s1', number, 2)] });

const SCREEN = 800;

const longSeason = (number: number, missing: { episode: number }[] = []) =>
  Season.parse({
    number,
    episodes: Array.from({ length: 8 }, (_, at) => episode('s1', number, at + 1)),
    missing,
  });

const SCROLL_PACE_MS = 20;

const scrollAt = async (top: number) => {
  scrollTo(top, 4000);
  await new Promise((resolve) => setTimeout(resolve, SCROLL_PACE_MS));
};

const seasonNames = () =>
  screen.getAllByRole('heading', { name: /^content\.season \d/ }).map((one) => one.textContent);

const pageScroller = () => {
  const [bar] = screen.getAllByRole('banner');
  const scroller = bar?.nextElementSibling;
  if (!scroller) {
    throw new Error('the page has no scroller');
  }
  return scroller;
};

const scrollTo = (top: number, height: number) => {
  const scroller = pageScroller();
  Object.defineProperties(scroller, {
    scrollTop: { configurable: true, writable: true, value: top },
    scrollHeight: { configurable: true, value: height },
    offsetHeight: { configurable: true, value: SCREEN },
  });
  fireEvent.scroll(scroller);
};

beforeEach(() => {
  resetPhone();
});

describe('the new page of a film', () => {
  beforeEach(async () => {
    Object.assign(phone, { params: { id: 'i1' } });
    phone.answers['/items/i1'] = film('i1', 'Heat');
    phone.answers['/items/i1/similar'] = [film('i2', 'Collateral')];
    open(<ItemRoute />);
    await screen.findByRole('heading', { name: 'Heat' });
  });

  it('opens on its tagline, over its summary and its genres', () => {
    expect(screen.getByText(facts.tagline)).toBeTruthy();
    expect(screen.getAllByText(facts.overview)).not.toHaveLength(0);
    expect(screen.getByText('genre.crime')).toBeTruthy();
  });

  it('goes on with its people, then the films like it', async () => {
    expect(screen.getByText('Al Pacino')).toBeTruthy();
    expect(await screen.findByText('Collateral')).toBeTruthy();
  });

  it('plays from the same button as before', () => {
    fireEvent.click(screen.getByText('player.play'));

    expect(phone.play).toHaveBeenCalledWith('i1', 0);
  });
});

describe('the new page of a series', () => {
  beforeEach(async () => {
    Object.assign(phone, { params: { id: 's1' } });
    const next = { ...episode('s1', 2, 1), episodeTitle: 'Hello' };
    phone.answers['/shows/s1'] = { show: severance, seasons: [season(1), season(2)] };
    phone.answers['/shows/s1/up-next'] = { item: MediaItem.parse(next), resume: true };
    open(<ShowRoute />);
    await screen.findByRole('heading', { name: 'Severance' });
  });

  it('tells the episode it goes on with', async () => {
    expect(await screen.findByText('Hello')).toBeTruthy();
    expect(screen.getByText('player.resumeEpisode 2 1')).toBeTruthy();
  });

  it('begins its list of episodes with the season being watched', async () => {
    expect(await screen.findByRole('heading', { name: 'content.season 2' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'content.season 1' })).toBeNull();
  });

  it('begins its list with the season chosen in the menu', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'content.season 2' }));

    fireEvent.click(await screen.findByText('content.season 1'));

    expect(await screen.findByRole('heading', { name: 'content.season 1' })).toBeTruthy();
    expect(screen.getAllByText(/^content\.episodeN 1/)).not.toHaveLength(0);
  });

  it('lists its episodes, then who plays in it', async () => {
    const episodes = await screen.findByRole('heading', { name: 'content.episodes' });
    const people = screen.getByText('Al Pacino');

    expect(episodes.compareDocumentPosition(people)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe('the episodes of a long series', () => {
  beforeEach(async () => {
    Object.assign(phone, { params: { id: 's1' } });
    phone.answers['/shows/s1'] = {
      show: severance,
      seasons: [longSeason(1, [{ episode: 9 }]), longSeason(2)],
    };
    open(<ShowRoute />);
    await screen.findByRole('heading', { name: 'content.season 1' });
  });

  it('go on with the next season as the page nears its end', async () => {
    scrollTo(100, 4000);
    const above = seasonNames();
    scrollTo(3000, 4000);

    expect(above).toEqual(['content.season 1']);
    expect(await screen.findByRole('heading', { name: 'content.season 2' })).toBeTruthy();
  });

  it('are passed to who plays in the series, and the next season waits for a return', async () => {
    await scrollAt(100);

    fireEvent.click(screen.getByRole('button', { name: 'content.cast' }));
    const reached = pageScroller().scrollTop;
    await scrollAt(3200);
    const passed = seasonNames();
    await scrollAt(100);
    await scrollAt(3000);

    expect(reached).toBe(4000);
    expect(passed).toEqual(['content.season 1']);
    expect(await screen.findByRole('heading', { name: 'content.season 2' })).toBeTruthy();
  });

  it('say how many of a season are here', () => {
    expect(screen.getByText('discover.episodesPartial 8 9')).toBeTruthy();
  });
});

describe('a series of one season', () => {
  it('says how many episodes it has and offers no other season', async () => {
    Object.assign(phone, { params: { id: 's1' } });
    phone.answers['/shows/s1'] = { show: seriesCard('s1', 'Severance'), seasons: [season(1)] };

    open(<ShowRoute />);

    expect(await screen.findByRole('heading', { name: 'content.season 1' })).toBeTruthy();
    expect(screen.getByText('content.episodeCount 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'content.season 1' })).toBeNull();
  });
});

describe('a title the phone holds the card of', () => {
  const { media } = phone.client.query;

  it('is a film drawn at once, then with its people', async () => {
    Object.assign(phone, { params: { id: 'i1' } });
    const { give } = answerLater('/items/i1', film('i1', 'Heat'));

    open(<ItemRoute />, (queries) =>
      queries.setQueryData(media.movieCards().queryKey, [filmCard('i1', 'Heat')]),
    );

    expect(screen.getByRole('heading', { name: 'Heat' })).toBeTruthy();
    expect(screen.queryByText('Cast')).toBeNull();
    give();
    expect(await screen.findByText('Al Pacino')).toBeTruthy();
  });

  it('is a series that waits for its episodes, then shows them', async () => {
    Object.assign(phone, { params: { id: 's1' } });
    const show = Show.parse(seriesCard('s1', 'Severance'));
    const { give } = answerLater('/shows/s1', { show, seasons: [season(1)] });

    open(<ShowRoute />, (queries) =>
      queries.setQueryData(media.showCards().queryKey, [seriesCard('s1', 'Severance')]),
    );

    expect(screen.getByRole('heading', { name: 'Severance' })).toBeTruthy();
    expect(screen.getByText('content.episodes')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'content.season 1' })).toBeNull();
    give();
    expect(await screen.findByRole('heading', { name: 'content.season 1' })).toBeTruthy();
  });
});
