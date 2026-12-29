import { MediaItem } from '@kromatv/client/media';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { filmCard } from '#mobile/lib/offline/catalogue.fixture';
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

const OVERVIEW = 'A crew of thieves plans one last job.';

const heat = (over: Partial<MediaItem> = {}): MediaItem => ({
  ...MediaItem.parse({
    ...movie([]),
    year: 1995,
    durationMs: 10_200_000,
    metadata: {
      provider: 'tmdb',
      tmdbId: 949,
      title: 'Heat',
      overview: OVERVIEW,
      genres: ['Crime'],
      tmdbUrl: '',
      rating: 7.9,
      cast: [{ name: 'Al Pacino', character: 'Vincent', profileUrl: null }],
    },
  }),
  ...over,
});

const saved = (positionMs: number) => ({
  itemId: 'i1',
  positionMs,
  durationMs: 10_200_000,
  updatedAt: '2026-12-19',
  resumable: true,
});

const opened = async (name: string | RegExp = 'Heat') => {
  openPage(<ItemRoute />);
  await screen.findByRole('heading', { name });
};

const more = (label: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'content.more' }));
  fireEvent.click(screen.getByText(label));
};

beforeEach(() => {
  resetPhone();
  Object.assign(phone, { params: { id: 'i1' } });
  phone.answers['/items/i1'] = heat();
});

describe('the address of a film or an episode', () => {
  it('leads home when it names no title', () => {
    Object.assign(phone, { params: {} });

    openPage(<ItemRoute />);

    expect(screen.getByText('sent to /')).toBeTruthy();
  });

  it('waits for the title, then says when the server failed', async () => {
    Reflect.deleteProperty(phone.answers, '/items/i1');

    openPage(<ItemRoute />);

    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(await screen.findByText('error.serverBody')).toBeTruthy();
  });

  it('asks for the title and the rest of its page at once', () => {
    openPage(<ItemRoute />);

    expect(phone.asked).toEqual(
      expect.arrayContaining(['/items/i1', '/progress/i1', '/items/i1/similar', '/watched']),
    );
  });
});

describe('what the page of a film says', () => {
  it('gives its year, its length and its rating under its name', async () => {
    await opened();

    expect(screen.getByText(/1995/).textContent).toContain('7.9');
  });

  it('gives its summary, its genres and its cast', async () => {
    await opened();

    expect(screen.getAllByText(OVERVIEW)).not.toHaveLength(0);
    expect(screen.getByText('genre.crime')).toBeTruthy();
    expect(screen.getByText('content.cast')).toBeTruthy();
    expect(screen.getByText('Al Pacino')).toBeTruthy();
  });

  it('leaves out what a film with no metadata does not have', async () => {
    phone.answers['/items/i1'] = heat({ metadata: null });

    await opened();

    expect(screen.queryByText('content.cast')).toBeNull();
    expect(screen.queryByText('genre.crime')).toBeNull();
  });

  it('offers titles like it once the server names some', async () => {
    phone.answers['/items/i1/similar'] = [heat({ id: MediaItem.shape.id.parse('i2') })];

    await opened();

    expect(await screen.findByText('content.similarTitles')).toBeTruthy();
  });

  it('asks for the titles like it once while the page is opened again', async () => {
    phone.answers['/items/i1/similar'] = [heat({ id: MediaItem.shape.id.parse('i2') })];
    const { rerender } = openPage(<ItemRoute key="first" />);
    await screen.findByText('content.similarTitles');

    rerender(<ItemRoute key="again" />);
    await waitFor(() => expect(phone.asked.filter((path) => path === '/items/i1')).toHaveLength(2));

    expect(phone.asked.filter((path) => path === '/items/i1/similar')).toHaveLength(1);
  });

  it('leaves out similar titles when there are none', async () => {
    phone.answers['/items/i1/similar'] = [];

    await opened();
    await waitFor(() => expect(phone.asked).toContain('/items/i1/similar'));

    expect(screen.queryByText('content.similarTitles')).toBeNull();
  });
});

describe('a film the phone holds the card of', () => {
  const { media, playback } = phone.client.query;

  const openedOnItsCard = () =>
    openPage(<ItemRoute />, (queries) => {
      queries.setQueryData(media.movieCards().queryKey, [filmCard('i1', 'Heat')]);
      queries.setQueryData(playback.progress().queryKey, [
        { ...saved(3_600_000), itemId: heat().id },
      ]);
    });

  it('is drawn at once, then with its cast', async () => {
    const { give } = answerLater('/items/i1', heat());

    openedOnItsCard();

    expect(screen.getByRole('heading', { name: 'Heat' })).toBeTruthy();
    expect(screen.queryByText('content.cast')).toBeNull();
    give();
    expect(await screen.findByText('content.cast')).toBeTruthy();
  });

  it('offers to go on from the last place known', () => {
    answerLater('/progress/i1', null);

    openedOnItsCard();

    expect(screen.getByText('player.resumeAt 1:00:00')).toBeTruthy();
  });

  it('is downloaded once its files are known', async () => {
    const { give } = answerLater('/items/i1', heat());
    openedOnItsCard();

    fireEvent.click(screen.getByText('offline.download'));
    expect(phone.chosen).not.toHaveBeenCalled();
    give();

    await waitFor(() =>
      expect(phone.chosen).toHaveBeenCalledWith(expect.objectContaining({ year: 1995 })),
    );
  });

  it('is not downloaded when the server does not answer', async () => {
    const { give } = answerLater('/items/i1', undefined);
    openedOnItsCard();

    fireEvent.click(screen.getByText('offline.download'));
    give();

    expect(await screen.findByText('error.serverBody')).toBeTruthy();
    expect(phone.chosen).not.toHaveBeenCalled();
  });

  it('shows the download the phone already holds', () => {
    phone.held.add('i1');
    answerLater('/items/i1', heat());

    openedOnItsCard();

    expect(screen.getByText('offline.downloaded')).toBeTruthy();
  });
});

describe('what the page of an episode says', () => {
  it('stands under its series and its number', async () => {
    phone.answers['/items/i1'] = episodeOf('s1');

    await opened(/The\s+Dundies/);

    expect(screen.getByText('The Office · S02E01')).toBeTruthy();
  });

  it('reports the episode as an episode', async () => {
    phone.answers['/items/i1'] = episodeOf('s1');
    await opened(/The\s+Dundies/);

    more('report.action');

    expect(phone.router.push).toHaveBeenCalledWith('/report/e1?kind=episode&title=The%20Dundies');
  });
});

describe('what a film plays', () => {
  it('is got ready while its page is read', async () => {
    await opened();

    expect(screen.getByText('i1 got ready')).toBeTruthy();
  });

  it('starts from the beginning', async () => {
    await opened();

    fireEvent.click(screen.getByText('player.play'));

    expect(phone.play).toHaveBeenCalledWith('i1', 0);
  });

  it('starts from where the viewer left', async () => {
    phone.answers['/progress/i1'] = saved(3_600_000);
    await opened();

    fireEvent.click(await screen.findByText('player.resumeAt 1:00:00'));

    expect(phone.play).toHaveBeenCalledWith('i1', 3_600_000);
  });

  it('names the television it plays on', async () => {
    phone.cast.device = { name: 'Living room' };

    await opened();

    expect(screen.getByText('cast.playOn Living room')).toBeTruthy();
  });
});

describe('the other actions on a film', () => {
  it('leads to a report on it', async () => {
    await opened();

    more('report.action');

    expect(phone.router.push).toHaveBeenCalledWith('/report/i1?kind=movie&title=Heat');
  });

  it('offers to unmark a film already watched', async () => {
    phone.answers['/watched'] = ['i1'];
    await opened();

    fireEvent.click(screen.getByRole('button', { name: 'content.more' }));

    expect(await screen.findByText('content.markUnwatched')).toBeTruthy();
  });
});
