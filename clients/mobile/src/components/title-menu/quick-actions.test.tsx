import { ItemId, ShowId } from '@kromatv/client/media';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import type { MenuTitle } from './menu-title';
import type { QuickAction, QuickActions } from './quick-actions.hook';

interface Marks {
  list: { inList: boolean; toggle: Mock };
  watched: { watched: boolean; toggle: Mock };
  rating: { reaction: string | null; choose: Mock };
}

const marks = vi.hoisted((): Marks => ({
  list: { inList: false, toggle: vi.fn() },
  watched: { watched: false, toggle: vi.fn() },
  rating: { reaction: null, choose: vi.fn() },
}));
const server = vi.hoisted(() => ({ upNext: vi.fn(), forget: vi.fn() }));
const router = vi.hoisted(() => ({ push: vi.fn() }));
const play = vi.hoisted(() => vi.fn());

vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, number>) =>
    vars ? `${key} ${Object.values(vars).join('.')}` : key,
}));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play }) }));
vi.mock('#mobile/lib/my-list.hook', () => ({ useMyList: () => marks.list }));
vi.mock('#mobile/lib/watched.hook', () => ({ useWatchedMark: () => marks.watched }));
vi.mock('#mobile/lib/reaction.hook', () => ({ useReaction: () => marks.rating }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    query: {
      playback: {
        upNext: (id: string) => ({ queryKey: ['upNext', id], queryFn: () => server.upNext(id) }),
        continueWatching: () => ({ queryKey: ['continue'], queryFn: () => [] }),
      },
    },
    playback: { forget: server.forget },
  }),
}));

const { useQuickActions } = await import('./quick-actions.hook');

const DUNE: MenuTitle = { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' };
const SEVERANCE: MenuTitle = { kind: 'show', id: ShowId.parse('shw_1'), name: 'Severance' };

function actionsFor(title: MenuTitle) {
  const queries = new QueryClient();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useQuickActions(title), { wrapper });
  return { result, queries };
}

const ids = (actions: readonly QuickAction[]) => actions.map((action) => action.id);

const menuOrder = ({ lead, rating, marks: kept, report }: QuickActions) => [
  lead.id,
  ...ids(rating),
  ...ids(kept),
  report.id,
];

beforeEach(() => {
  marks.list.inList = false;
  marks.watched.watched = false;
  marks.rating.reaction = null;
  server.forget.mockResolvedValue(undefined);
});

describe('the quick actions of a held film or show', () => {
  it('plays, rates, keeps and reports a film, in that order', () => {
    const { result } = actionsFor(DUNE);

    expect(menuOrder(result.current)).toEqual([
      'play',
      'not-for-me',
      'like',
      'love',
      'list',
      'watched',
      'report',
    ]);
  });

  it('plays a film from where the viewer left it', () => {
    const { result } = actionsFor(DUNE);

    result.current.lead.run();

    expect(play).toHaveBeenCalledWith('itm_1');
  });

  it('plays the episode the server says a show continues with', async () => {
    server.upNext.mockResolvedValue({ item: episodeOf('shw_1'), resume: false });
    const { result } = actionsFor(SEVERANCE);

    result.current.lead.run();

    await waitFor(() => expect(play).toHaveBeenCalledWith('e1'));
    expect(server.upNext).toHaveBeenCalledWith('shw_1');
  });

  it('plays nothing when a show has nothing left to continue with', async () => {
    server.upNext.mockResolvedValue(null);
    const { result } = actionsFor(SEVERANCE);

    result.current.lead.run();

    await waitFor(() => expect(server.upNext).toHaveBeenCalled());
    expect(play).not.toHaveBeenCalled();
  });

  it('offers to take a title off the list once it is on it', () => {
    marks.list.inList = true;

    const { result } = actionsFor(DUNE);

    const list = result.current.marks.find((action) => action.id === 'list');
    expect(list).toMatchObject({ label: 'content.removeFromList', icon: 'bookmark-off' });
  });

  it('offers to mark a watched title unwatched', () => {
    marks.watched.watched = true;

    const { result } = actionsFor(DUNE);

    const watched = result.current.marks.find((action) => action.id === 'watched');
    expect(watched).toMatchObject({ label: 'content.markUnwatched', icon: 'eye-off' });
  });

  it('fills the reaction the viewer gave, and takes it back when chosen again', () => {
    marks.rating.reaction = 'love';
    const { result } = actionsFor(DUNE);
    const love = result.current.rating.find((action) => action.id === 'love');

    love?.run();

    expect(result.current.reaction).toBe('love');
    expect(love).toMatchObject({ icon: 'heart-filled' });
    expect(marks.rating.choose).toHaveBeenCalledWith(null);
  });

  it('says a reaction the viewer had not given yet', () => {
    const { result } = actionsFor(DUNE);

    result.current.rating.find((action) => action.id === 'like')?.run();

    expect(marks.rating.choose).toHaveBeenCalledWith('like');
  });

  it('reports a show under its own name', () => {
    const { result } = actionsFor(SEVERANCE);

    result.current.report.run();

    expect(router.push).toHaveBeenCalledWith('/report/shw_1?kind=show&title=Severance');
  });
});

describe('the quick actions of a title the viewer left part way', () => {
  const resumedEpisode: MenuTitle = { kind: 'resume', item: episodeOf('shw_9') };
  const resumedFilm: MenuTitle = { kind: 'resume', item: movie([]) };

  it('resumes an episode by its number, reaches its show and drops it from Continue watching', () => {
    const { result } = actionsFor(resumedEpisode);

    expect(result.current.lead.label).toBe('player.resumeEpisode 2.1');
    expect(menuOrder(result.current)).toEqual(['play', 'series', 'watched', 'forget', 'report']);
  });

  it('opens the show page of the episode', () => {
    const { result } = actionsFor(resumedEpisode);

    result.current.marks.find((action) => action.id === 'series')?.run();

    expect(router.push).toHaveBeenCalledWith('/show/shw_9');
  });

  it("opens a film's own page for more about it", () => {
    const { result } = actionsFor(resumedFilm);

    result.current.marks.find((action) => action.id === 'info')?.run();

    expect(result.current.lead.label).toBe('player.resume');
    expect(router.push).toHaveBeenCalledWith('/item/i1');
  });

  it('forgets the position, then asks for Continue watching again', async () => {
    const { result, queries } = actionsFor(resumedFilm);
    const asked = vi.spyOn(queries, 'invalidateQueries');

    result.current.marks.find((action) => action.id === 'forget')?.run();

    await waitFor(() => expect(asked).toHaveBeenCalledWith({ queryKey: ['continue'] }));
    expect(server.forget).toHaveBeenCalledWith('i1');
  });
});

describe('the quick actions of an episode on its show page', () => {
  it('plays it by its number, opens its own page and marks it, without a rating', () => {
    const { result } = actionsFor({ kind: 'episode', item: episodeOf('shw_9') });

    expect(result.current.lead.label).toBe('player.playEpisode 2.1');
    expect(result.current.marks.map((action) => action.label)).toEqual([
      'content.seeDetails',
      'content.markWatched',
    ]);
    expect(result.current.rating).toEqual([]);
  });
});
