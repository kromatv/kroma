// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { useRouteGuards } from './use-route-guards.hook';

interface Mocks {
  replace: Mock;
  reset: Mock;
  onSearch: Mock<(handler: () => void) => () => void>;
  onListen: Mock<(handler: () => void) => () => void>;
  clearDeepLink: Mock;
  openRoom: Mock;
  route: string;
  ready: boolean;
  user: { kids?: boolean } | null;
  deepLink: { type: 'movie' | 'show' | 'room'; id: string } | null;
  movies: { id: string }[];
  shows: { id: string }[];
}

const mocks: Mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  reset: vi.fn(),
  onSearch: vi.fn(),
  onListen: vi.fn(),
  clearDeepLink: vi.fn(),
  openRoom: vi.fn(),
  route: 'home',
  ready: true,
  user: null,
  deepLink: null,
  movies: [],
  shows: [],
}));

vi.mock('#tv/shared/navigation/router', () => ({
  useNav: () => ({ route: { name: mocks.route }, replace: mocks.replace, reset: mocks.reset }),
}));
vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: mocks.user, ready: mocks.ready }),
}));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({
    deepLink: mocks.deepLink,
    movies: mocks.movies,
    shows: mocks.shows,
    clearDeepLink: mocks.clearDeepLink,
  }),
}));
vi.mock('#tv/shared/together/use-open-room.hook', () => ({
  useOpenRoom: () => mocks.openRoom,
}));
vi.mock('#tv/shared/search/search-request', () => ({
  useSearchRequests: () => ({ onSearchRequest: mocks.onSearch, onListenRequest: mocks.onListen }),
}));

function asked(request: Mocks['onSearch']): () => void {
  return request.mock.calls[0]?.[0] ?? (() => undefined);
}

afterEach(() => {
  Object.assign(mocks, {
    route: 'home',
    ready: true,
    user: null,
    deepLink: null,
    movies: [],
    shows: [],
  });
});

describe('the television’s route guards', () => {
  it('take the television where its session must be', () => {
    renderHook(() => useRouteGuards());

    expect(mocks.replace).toHaveBeenCalledWith('profiles');
  });

  it('move nothing while the session is still being resumed', () => {
    mocks.ready = false;

    renderHook(() => useRouteGuards());

    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('answer the platform’s search once signed in', () => {
    mocks.user = {};
    renderHook(() => useRouteGuards());

    asked(mocks.onSearch)();

    expect(mocks.reset).toHaveBeenCalledWith('search');
  });

  it('leave the platform’s search and voice requests alone while signed out', () => {
    renderHook(() => useRouteGuards());

    expect(mocks.onSearch).not.toHaveBeenCalled();
    expect(mocks.onListen).not.toHaveBeenCalled();
  });

  it('open the search a voice request asks for', () => {
    mocks.user = {};
    renderHook(() => useRouteGuards());

    asked(mocks.onListen)();

    expect(mocks.reset).toHaveBeenCalledWith('search');
  });

  it('stay on the search when a voice request arrives there', () => {
    mocks.user = {};
    mocks.route = 'search';
    renderHook(() => useRouteGuards());

    asked(mocks.onListen)();

    expect(mocks.reset).not.toHaveBeenCalled();
  });

  it('open the film a deep link names, then forget the link', () => {
    mocks.user = {};
    mocks.movies = [{ id: 'm1' }];
    mocks.deepLink = { type: 'movie', id: 'm1' };

    renderHook(() => useRouteGuards());

    expect(mocks.reset).toHaveBeenCalledWith('movie', { item: { id: 'm1' } });
    expect(mocks.clearDeepLink).toHaveBeenCalled();
  });

  it('open the show a deep link names, then forget the link', () => {
    mocks.user = {};
    mocks.shows = [{ id: 's1' }];
    mocks.deepLink = { type: 'show', id: 's1' };

    renderHook(() => useRouteGuards());

    expect(mocks.reset).toHaveBeenCalledWith('show', { show: { id: 's1' } });
    expect(mocks.clearDeepLink).toHaveBeenCalled();
  });

  it.each<'show' | 'movie'>(['show', 'movie'])(
    'keep a deep link to a %s until the catalogue holds it',
    (type) => {
      mocks.user = {};
      mocks.deepLink = { type, id: 't1' };

      renderHook(() => useRouteGuards());

      expect(mocks.reset).not.toHaveBeenCalled();
      expect(mocks.clearDeepLink).not.toHaveBeenCalled();
    },
  );

  it('open the room a deep link names at once, then forget the link', () => {
    mocks.user = {};
    mocks.deepLink = { type: 'room', id: 'r1' };

    renderHook(() => useRouteGuards());

    expect(mocks.openRoom).toHaveBeenCalledWith('r1');
    expect(mocks.clearDeepLink).toHaveBeenCalled();
    expect(mocks.reset).not.toHaveBeenCalled();
  });

  it('open no deep link before anyone is signed in', () => {
    mocks.movies = [{ id: 'm1' }];
    mocks.deepLink = { type: 'movie', id: 'm1' };

    renderHook(() => useRouteGuards());

    expect(mocks.clearDeepLink).not.toHaveBeenCalled();
  });
});
