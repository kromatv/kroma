// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { build } from '#web/shared/lib/catalog/title-view.fixture';
import { useTitleRequest } from './use-title-request.hook';

const requests = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => ({ client: { requests } }) }));

afterEach(() => {
  vi.clearAllMocks();
});

function season(number: number, episode = `e${number}`): TitleSeason {
  return {
    number,
    name: null,
    ownName: null,
    overview: null,
    poster: null,
    episodeCount: 1,
    episodesAvailable: 0,
    available: false,
    requested: false,
    airDate: null,
    episodes: [mediaItem({ id: episode, kind: 'episode' })],
    missing: [],
    cast: [],
  };
}

function owned(number: number): TitleSeason {
  return { ...season(number), episodesAvailable: 1, available: true };
}

function showView(...seasons: TitleSeason[]): TitleView {
  const film = build({ source: 'movie', item: mediaItem(), similar: [], discover: null });
  return { ...film, kind: 'show', tmdbId: 9, seasons };
}

function render(initial: TitleView) {
  return renderHook((props: { initial: TitleView }) => useTitleRequest(props.initial), {
    initialProps: { initial },
    wrapper: ({ children }: { children: ReactNode }) => (
      <I18nProvider locale="en">{children}</I18nProvider>
    ),
  });
}

it('shows the view it was handed last, so a reloaded title reaches the page', () => {
  const before = showView(season(1));
  const after = showView(season(1, 'e1-with-a-thumbnail'));
  const { result, rerender } = render(before);

  rerender({ initial: after });

  expect(result.current.view).toBe(after);
});

it('keeps a season requested from the page over a reloaded view', async () => {
  requests.create.mockResolvedValue({ status: 'pending' });
  const { result, rerender } = render(showView(season(1)));

  act(() => result.current.requestSeason(1));
  await waitFor(() => expect(result.current.view.requestStatus).toBe('pending'));
  rerender({ initial: showView(season(1, 'e1-reloaded')) });

  expect(result.current.view.seasons[0]?.requested).toBe(true);
  expect(result.current.view.seasons[0]?.episodes[0]?.id).toBe('e1-reloaded');
  expect(requests.create).toHaveBeenCalledWith({
    kind: 'show',
    tmdbId: 9,
    seasons: [1],
    episodes: undefined,
  });
});

it('marks every season still missing when the whole show is asked for', async () => {
  requests.create.mockResolvedValue({ status: 'pending' });
  const { result } = render(showView(owned(1), season(2)));

  act(() => result.current.requestAllSeasons());

  await waitFor(() => expect(result.current.view.requestStatus).toBe('pending'));
  expect(result.current.view.seasons.map((one) => one.requested)).toEqual([false, true]);
  expect(requests.create).toHaveBeenCalledWith({
    kind: 'show',
    tmdbId: 9,
    seasons: null,
    episodes: undefined,
  });
});

it('asks for the episodes picked and leaves their season as it was', async () => {
  requests.create.mockResolvedValue({ status: 'pending' });
  const { result } = render(showView(season(1)));

  act(() => result.current.toggleEpisode(1, 2));
  act(() => result.current.requestSelected());

  await waitFor(() => expect(result.current.view.requestStatus).toBe('pending'));
  expect(result.current.view.seasons[0]?.requested).toBe(false);
  expect(result.current.pendingEps.size).toBe(1);
  expect(requests.create).toHaveBeenCalledWith({
    kind: 'show',
    tmdbId: 9,
    seasons: null,
    episodes: [{ season: 1, episode: 2 }],
  });
});

it('scrolls to the episodes of a show rather than asking for all of it', () => {
  const list = document.createElement('section');
  list.id = 'episodes';
  const scrolled = vi.fn();
  list.scrollIntoView = scrolled;
  document.body.append(list);
  const { result } = render(showView(season(1)));

  act(() => result.current.onRequestClick());
  list.remove();

  expect(scrolled).toHaveBeenCalledWith({ behavior: 'smooth' });
  expect(requests.create).not.toHaveBeenCalled();
});

it('asks for the whole show when there is no season to pick from', async () => {
  requests.create.mockResolvedValue({ status: 'pending' });
  const { result } = render(showView());

  await act(async () => result.current.onRequestClick());

  expect(requests.create).toHaveBeenCalledWith({ kind: 'show', tmdbId: 9, seasons: null });
});

it('asks for a film from the same button', async () => {
  requests.create.mockResolvedValue({ status: 'pending' });
  const { result } = render({ ...showView(season(1)), kind: 'movie' });

  await act(async () => result.current.onRequestClick());

  expect(requests.create).toHaveBeenCalledWith({ kind: 'movie', tmdbId: 9, seasons: null });
});

it('asks for nothing while no episode is picked, or for a title TMDB does not know', () => {
  const { result } = render(showView(season(1)));
  const { result: unknown } = render({ ...showView(season(1)), tmdbId: null });

  act(() => result.current.requestSelected());
  act(() => unknown.current.requestAllSeasons());

  expect(requests.create).not.toHaveBeenCalled();
});

it('is busy until the server has answered, and drops the last refusal when asked again', async () => {
  requests.create.mockRejectedValueOnce(new Error('offline'));
  const { result } = render(showView(season(1)));
  await act(async () => result.current.requestSeason(1));
  const refused = result.current.error;
  requests.create.mockReturnValueOnce(new Promise(() => undefined));

  act(() => result.current.requestSeason(1));

  expect(refused).toBe('Request failed');
  expect(result.current.error).toBeNull();
  expect(result.current.busy).toBe(true);
});

it('keeps the picks when the request is refused', async () => {
  requests.create.mockRejectedValue(new Error('offline'));
  const { result } = render(showView(season(1)));
  act(() => result.current.toggleEpisode(1, 2));

  await act(async () => result.current.requestSelected());

  expect(result.current.selected.size).toBe(1);
  expect(result.current.busy).toBe(false);
});
