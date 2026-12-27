import type { Route } from '@kromatv/client';
import { probeHealth } from '../connection/health-probe';

const PATIENCE_MS = 3000;
const ASK_AGAIN_MS = 2000;

/** The addresses to ask for one piece of a stream, in order: always two for a
 * piece the server holds, the same one twice off a direct route. */
export type StreamAddresses = (uri: string) => [string, ...string[]];

/** Lets an engine that asks for its stream piece by piece follow `route` while
 * the film plays: the address in use first, whichever one the stream was opened
 * at, and the canonical one behind it. */
export function streamAddresses(route: Route): StreamAddresses {
  const known = new Set([route.canonical, route.media()]);
  return (uri) => {
    known.add(route.media());
    const base = [...known].find((each) => uri.startsWith(`${each}/`));
    if (base === undefined) {
      return [uri];
    }
    const piece = uri.slice(base.length);
    return [route.media() + piece, route.canonical + piece];
  };
}

/** The hls.js options that send each of its requests where `addresses` says. */
export function hlsRouteConfig(addresses: StreamAddresses) {
  return {
    xhrSetup: (xhr: XMLHttpRequest, url: string) => {
      xhr.open('GET', addresses(url)[0], true);
    },
  };
}

/** A player on one title. `follows` says whether its engine changes address by
 * itself, and `reopen` opens the title again where it stands. */
export interface RoutedPlayer {
  follows(): boolean;
  reopen(): void;
}

const answers = async (base: string) =>
  (await probeHealth(globalThis.fetch, base, PATIENCE_MS)) !== null;

/** Reopens a title whose player holds on to an address the route has left, once
 * that address no longer answers and the one in use does. While neither answers
 * the player keeps what it has buffered. Returns the stop function. */
export function reopenOnLostRoute(route: Route, player: RoutedPlayer): () => void {
  const watch = { held: route.media(), isSettling: false, isStopped: false };
  const unsubscribe = route.subscribe(() => {
    const left = watch.held;
    if (watch.isSettling || left === route.media()) {
      return;
    }
    watch.held = route.media();
    if (!player.follows()) {
      watch.isSettling = true;
      void settle({ route, player, watch }, left).finally(() => {
        watch.isSettling = false;
        watch.held = route.media();
      });
    }
  });
  return () => {
    watch.isStopped = true;
    unsubscribe();
  };
}

interface Leaving {
  route: Route;
  player: RoutedPlayer;
  watch: { isStopped: boolean };
}

async function settle(leaving: Leaving, left: string): Promise<void> {
  const { route, player, watch } = leaving;
  const [isLeftAlive, isNextAlive] = await Promise.all([answers(left), answers(route.media())]);
  if (watch.isStopped || isLeftAlive) {
    return;
  }
  if (isNextAlive) {
    player.reopen();
    return;
  }
  await new Promise((wake) => setTimeout(wake, ASK_AGAIN_MS));
  await settle(leaving, left);
}
