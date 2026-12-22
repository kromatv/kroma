import type { MediaCard, Show } from '@kromatv/client/media';
import { useEffect, useEffectEvent } from 'react';
import { sessionTarget } from '#tv/shared/navigation/nav-policy';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { type TvNav, useNav } from '#tv/shared/navigation/router';
import { useSearchRequests } from '#tv/shared/search/search-request';
import type { DeepLink } from '#tv/shared/preview';
import { useOpenRoom } from '#tv/shared/together/use-open-room.hook';

/** Keeps the television on a screen its session may be on, opens the search
 *  the platform asks for once signed in, and opens what a link names: a title
 *  once the catalogue holds it, a room at once. */
export function useRouteGuards(): void {
  useSessionGuard();
  useSearchShortcuts();
  useDeepLinks();
}

function useSessionGuard(): void {
  const nav = useNav();
  const { user, ready } = useAuth();
  useEffect(() => {
    const target = sessionTarget({ ready, user, route: nav.route.name });
    if (target) {
      nav.replace(target);
    }
  }, [ready, user, nav]);
}

function useSearchShortcuts(): void {
  const nav = useNav();
  const { user } = useAuth();
  const { onSearchRequest, onListenRequest } = useSearchRequests();
  useEffect(() => {
    if (!user) {
      return undefined;
    }
    return onSearchRequest(() => nav.reset('search'));
  }, [user, nav, onSearchRequest]);
  useEffect(() => {
    if (!user) {
      return undefined;
    }
    return onListenRequest(() => {
      if (nav.route.name !== 'search') {
        nav.reset('search');
      }
    });
  }, [user, nav, onListenRequest]);
}

function useDeepLinks(): void {
  const nav = useNav();
  const { user } = useAuth();
  const { deepLink, movies, shows, clearDeepLink } = useConnection();
  const openRoom = useEffectEvent(useOpenRoom());
  useEffect(() => {
    if (!user || !deepLink) {
      return;
    }
    if (deepLink.type === 'room') {
      clearDeepLink();
      openRoom(deepLink.id);
    } else if (openDeepLink(nav, deepLink, { movies, shows })) {
      clearDeepLink();
    }
  }, [user, deepLink, movies, shows, nav, clearDeepLink]);
}

function openDeepLink(
  nav: Pick<TvNav, 'reset'>,
  link: DeepLink,
  catalogue: Readonly<{ movies: readonly MediaCard[]; shows: readonly Show[] }>,
): boolean {
  if (link.type === 'movie') {
    const item = catalogue.movies.find((movie) => movie.id === link.id);
    if (item) {
      nav.reset('movie', { item });
    }
    return item !== undefined;
  }
  const show = catalogue.shows.find((candidate) => candidate.id === link.id);
  if (show) {
    nav.reset('show', { show });
  }
  return show !== undefined;
}
