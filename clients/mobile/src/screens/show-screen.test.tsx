import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { MediaItem, Season, Show } from '@kromatv/client/media';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { episode, seriesCard } from '#mobile/lib/offline/catalogue.fixture';
import { answerLater, openPage, phone, resetPhone } from './title-screen.fixture';

const sharePage = vi.hoisted(() => vi.fn<(path: string) => void>());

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
vi.mock('#mobile/lib/share-page.hook', () => ({ useSharePage: () => sharePage }));
vi.mock('#mobile/lib/play.hook', async () => (await import('./title-screen.fixture')).playStub);
vi.mock(
  '#mobile/player/ahead/ready-to-play.component',
  async () => (await import('./title-screen.fixture')).readyToPlayStub,
);
vi.mock('#mobile/components/online-only.component', () => ({ OnlineOnly: () => null }));
vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: { children: (hold: undefined) => ReactNode }) => children(undefined),
}));

const { default: ShowRoute } = await import('../app/(app)/show/[id]');

const metadata = {
  provider: 'tmdb',
  tmdbId: 95_396,
  title: 'Severance',
  overview: 'Mark leads a team whose memories are divided.',
  genres: ['Drama'],
  tmdbUrl: '',
  rating: 8.4,
  cast: [{ name: 'Adam Scott', character: 'Mark', profileUrl: null }],
};

const show = (over: Partial<Show> = {}): Show => ({
  ...Show.parse({ ...seriesCard('s1', 'Severance'), metadata }),
  ...over,
});

const season = (number: number, over: Partial<Season> = {}): Season => ({
  ...Season.parse({ number, episodes: [episode('s1', number, 1), episode('s1', number, 2)] }),
  ...over,
});

const next = (over: Partial<MediaItem> = {}): MediaItem =>
  MediaItem.parse({ ...episode('s1', 2, 1), episodeTitle: 'Hello', ...over });

function answered(shown: Show = show(), seasons: Season[] = [season(1), season(2)]) {
  phone.answers['/shows/s1'] = { show: shown, seasons };
}

function continues(item: MediaItem) {
  phone.answers['/shows/s1/up-next'] = { item, resume: false };
}

function resumes(item: MediaItem) {
  phone.answers['/shows/s1/up-next'] = { item, resume: true };
}

const PLATFORM = testPlatform({ client: phone.client });

const opened = async () => {
  openPage(
    <AppPlatformContext value={PLATFORM}>
      <ShowRoute />
    </AppPlatformContext>,
  );
  await screen.findByRole('heading', { name: 'Severance' });
};

beforeEach(() => {
  resetPhone();
  Object.assign(phone, { params: { id: 's1' } });
  answered();
});

afterEach(() => {
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
});

describe('the address of a series', () => {
  it('leads home when it names no series', () => {
    Object.assign(phone, { params: { id: 'undefined' } });

    openPage(<ShowRoute />);

    expect(screen.getByText('sent to /')).toBeTruthy();
  });

  it('waits for the series, then says when the server failed', async () => {
    Reflect.deleteProperty(phone.answers, '/shows/s1');

    openPage(<ShowRoute />);

    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(await screen.findByText('error.serverBody')).toBeTruthy();
  });
});

describe('a series the phone holds the card of', () => {
  const { media, playback } = phone.client.query;

  const openedOnItsCard = (leftOff: MediaItem[] = [], positionMs = 60_000) =>
    openPage(<ShowRoute />, (queries) => {
      queries.setQueryData(media.showCards().queryKey, [seriesCard('s1', 'Severance')]);
      queries.setQueryData(
        playback.continueWatching().queryKey,
        leftOff.map((item) => ({ item, positionMs, durationMs: null, updatedAt: '' })),
      );
    });

  it('is drawn at once, then with its episodes', async () => {
    const { give } = answerLater('/shows/s1', { show: show(), seasons: [season(1)] });

    openedOnItsCard();

    expect(screen.getByRole('heading', { name: 'Severance' })).toBeTruthy();
    expect(screen.getByText('content.episodes')).toBeTruthy();
    expect(screen.queryByText('Episode 1')).toBeNull();
    give();
    expect(await screen.findByText('Episode 1')).toBeTruthy();
  });

  it('plays the episode the server names, though pressed before', async () => {
    const { give } = answerLater('/shows/s1/up-next', { item: next(), resume: false });
    openedOnItsCard();

    fireEvent.click(screen.getByText('player.play'));
    expect(phone.play).not.toHaveBeenCalled();
    give();

    await waitFor(() => expect(phone.play).toHaveBeenCalledWith('s1-s2e1'));
  });

  it('plays nothing when the server then says there is nothing left', async () => {
    const { give } = answerLater('/shows/s1/up-next', null);
    openedOnItsCard();

    fireEvent.click(screen.getByText('player.play'));
    give();

    await waitFor(() => expect(screen.queryByText('player.play')).toBeNull());
    expect(phone.play).not.toHaveBeenCalled();
  });

  it('names the episode left off while the server is asked, and plays the one it answers', async () => {
    const { give } = answerLater('/shows/s1/up-next', {
      item: episode('s1', 2, 2),
      resume: false,
    });
    openedOnItsCard([episode('s2', 1, 1), next()]);

    fireEvent.click(screen.getByText('player.resumeEpisode 2 1'));
    give();

    await waitFor(() => expect(phone.play).toHaveBeenCalledWith('s1-s2e2'));
    expect(screen.getByText('player.playEpisode 2 2')).toBeTruthy();
  });

  it.each([
    { says: 'player.playEpisode 2 1', positionMs: 0 },
    { says: 'player.resumeEpisode 2 1', positionMs: 1 },
  ])('offers $says for an episode left at $positionMs', ({ says, positionMs }) => {
    answerLater('/shows/s1/up-next', undefined);

    openedOnItsCard([next()], positionMs);

    expect(screen.getByText(says)).toBeTruthy();
  });

  it('plays the episode left off when the server does not say', async () => {
    const { give } = answerLater('/shows/s1/up-next', undefined);
    openedOnItsCard([next()]);

    fireEvent.click(screen.getByText('player.resumeEpisode 2 1'));
    give();

    await waitFor(() => expect(phone.play).toHaveBeenCalledWith('s1-s2e1'));
  });
});

describe('what a series page says of the series', () => {
  it('gives its year, its seasons and its rating under its name', async () => {
    await opened();

    expect(screen.getByText(/2019 · content\.seasonCount 2/).textContent).toContain('8.4');
  });

  it('wears an HDR badge when the series has one', async () => {
    const video = { codec: 'hevc', width: 3840, height: 2160, hdr: true, bitDepth: 10 };
    phone.answers['/shows/s1'] = { show: { ...show(), video }, seasons: [] };

    await opened();

    expect(screen.getByText('HDR')).toBeTruthy();
  });

  it('gives its summary and its genres', async () => {
    await opened();

    expect(screen.getAllByText(metadata.overview)).not.toHaveLength(0);
    expect(screen.getByText('genre.drama')).toBeTruthy();
  });

  it('lists its cast', async () => {
    await opened();

    expect(screen.getByText('content.cast')).toBeTruthy();
    expect(screen.getByText('Adam Scott')).toBeTruthy();
  });

  it('lists the cast of the season on screen when the series names none', async () => {
    const cast = [{ name: 'Britt Lower', character: 'Helly', profileUrl: null }];
    answered(show({ metadata: null }), [season(1, { cast })]);

    await opened();

    expect(screen.getByText('Britt Lower')).toBeTruthy();
  });

  it('leaves out the cast when nothing names one', async () => {
    answered(show({ metadata: null }));

    await opened();

    expect(screen.queryByText('content.cast')).toBeNull();
  });
});

describe('what a series plays', () => {
  it('is got ready while its page is read', async () => {
    continues(next());

    await opened();

    expect(await screen.findByText('s1-s2e1 got ready')).toBeTruthy();
  });

  it('gets nothing ready before the server says what comes next', async () => {
    await opened();

    expect(screen.queryByText(/got ready/)).toBeNull();
  });

  it('starts the episode the server says comes next', async () => {
    continues(next());
    await opened();

    fireEvent.click(await screen.findByText('player.playEpisode 2 1'));

    expect(phone.play).toHaveBeenCalledWith('s1-s2e1');
  });

  it('says resume for an episode already started', async () => {
    resumes(next());

    await opened();

    expect(await screen.findByText('player.resumeEpisode 2 1')).toBeTruthy();
  });

  it('says to go on, with no number, for an episode that has none', async () => {
    resumes(next({ season: null, episode: null }));

    await opened();

    expect(await screen.findByText('player.resume')).toBeTruthy();
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('shows how much of the next episode was watched', async () => {
    continues(next());
    phone.answers['/progress'] = [
      { itemId: 's1-s2e1', positionMs: 600_000, durationMs: null, updatedAt: '2026-12-19' },
    ];
    const { container } = openPage(<ShowRoute />);

    fireEvent.click(await screen.findByText('Hello'));

    await waitFor(() => expect(container.innerHTML).toContain('width: 25%'));
    expect(phone.play).toHaveBeenCalledWith('s1-s2e1');
  });

  it('offers no play with nothing to play next', async () => {
    phone.answers['/shows/s1/up-next'] = null;

    await opened();
    await waitFor(() => expect(phone.asked).toContain('/shows/s1/up-next'));

    expect(screen.queryByText(/^player\.play/)).toBeNull();
    expect(screen.queryByText('content.upNext')).toBeNull();
  });
});

describe('the seasons of a series', () => {
  it('opens on the first season', async () => {
    await opened();

    expect(screen.getByRole('button', { name: 'content.season 1' })).toBeTruthy();
    expect(screen.getByText('Episode 1')).toBeTruthy();
    expect(screen.getByText('Episode 2')).toBeTruthy();
  });

  it('heads the episodes of a season with its banner', async () => {
    answered(show(), [season(1, { bannerUrl: '/api/images/banner.webp' })]);

    await opened();

    expect(document.querySelector('img[src*="/api/images/banner.webp"]')).toBeTruthy();
  });

  it('turns to the season picked in the menu', async () => {
    answered(show(), [season(1), season(2, { name: 'Cold Harbor', episodes: [next()] })]);
    await opened();

    fireEvent.click(screen.getByRole('button', { name: 'content.season 1' }));
    fireEvent.click(await screen.findByText('content.season 2 · Cold Harbor'));

    expect(screen.getByText('Hello')).toBeTruthy();
    expect(screen.queryByText('Episode 2')).toBeNull();
  });

  it('counts the episodes of each season in the menu', async () => {
    answered(show(), [season(1), season(2, { episodes: [next()] })]);
    await opened();

    fireEvent.click(screen.getByRole('button', { name: 'content.season 1' }));

    expect(await screen.findByText('content.episodeCount 2')).toBeTruthy();
    expect(screen.getByText('content.episodeCount 1')).toBeTruthy();
  });

  it('closes the menu on a press beside it', async () => {
    await opened();
    fireEvent.click(screen.getByRole('button', { name: 'content.season 1' }));
    const row = await screen.findByText('content.season 2');

    fireEvent.click(menuBackdrop(row));

    await waitFor(() => expect(screen.queryByText('content.season 2')).toBeNull());
  });

  it('gives the summary of the season on screen', async () => {
    answered(show(), [season(1, { overview: 'The first quarter.' })]);

    await opened();

    expect(screen.getAllByText('The first quarter.')).not.toHaveLength(0);
  });

  it('marks the episodes watched and fills the bar of one started', async () => {
    phone.answers['/watched'] = ['s1-s1e1'];
    phone.answers['/progress'] = [
      { itemId: 's1-s1e2', positionMs: 1_200_000, durationMs: 2_400_000, updatedAt: '2026-12-19' },
    ];

    const { container } = openPage(<ShowRoute />);
    await screen.findByText('Episode 1');

    await waitFor(() => expect(container.innerHTML).toContain('width: 50%'));
    expect(container.querySelectorAll('.tabler-icon-check')).toHaveLength(1);
  });

  it('shows no episodes for a series with no season', async () => {
    answered(show(), []);

    await opened();

    expect(screen.queryByText('content.episodes')).toBeNull();
  });

  it('puts the episodes beside the summary on a wide page', async () => {
    Object.defineProperty(document.documentElement, 'clientWidth', {
      configurable: true,
      value: 1180,
    });
    window.dispatchEvent(new Event('resize'));

    await opened();

    const [summary] = screen.getAllByText(metadata.overview);
    const column = screen.getByText('content.episodes').closest('div');
    expect(columnsOf(summary, column)).toBe('row');
  });
});

describe('the other actions on a series', () => {
  it('leads to a report on it', async () => {
    await opened();

    fireEvent.click(screen.getByRole('button', { name: 'content.more' }));
    fireEvent.click(screen.getByText('report.action'));

    expect(phone.router.push).toHaveBeenCalledWith('/report/s1?kind=show&title=Severance');
  });

  it('shares its page on the server', async () => {
    await opened();

    fireEvent.click(screen.getByRole('button', { name: 'content.more' }));
    fireEvent.click(screen.getByText('common.share'));

    expect(sharePage).toHaveBeenCalledExactlyOnceWith('/shows/s1');
  });

  it('adds what the modules offer on it', async () => {
    phone.answers['/ui/actions'] = {
      actions: [
        { module: 'tv.kroma.notes', id: 'pin', slot: 'title.actions', label: 'Pin', icon: 'pin' },
      ],
    };
    await opened();
    await waitFor(() => expect(phone.asked).toContain('/ui/actions'));

    fireEvent.click(screen.getByRole('button', { name: 'content.more' }));

    expect(await screen.findByText('Pin')).toBeTruthy();
  });
});

function menuBackdrop(row: HTMLElement): Element {
  const menu = row.closest('[style*="top"]');
  const backdrop = menu?.previousElementSibling;
  if (!backdrop) {
    throw new Error('no backdrop behind the menu');
  }
  return backdrop;
}

function columnsOf(left: Element | undefined, right: Element | null): string {
  let shared = left?.parentElement;
  while (shared && !shared.contains(right)) {
    shared = shared.parentElement;
  }
  return shared ? getComputedStyle(shared).flexDirection : '';
}
