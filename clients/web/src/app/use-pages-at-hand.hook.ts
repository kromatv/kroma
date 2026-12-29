import { countryName } from '@kromatv/core';
import { type AnyRouter, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { prepareShaka } from '#web/features/playback/engine/shaka-engine';

const SETTLED_MS = 3000;

const READER_PAGES = '/_app/';
const CONSOLE_PAGES = '/admin/';
const ANY_COUNTRY = 'US';

function fetchCode(router: AnyRouter, pages: string): void {
  for (const route of Object.values(router.routesById)) {
    if (route.id.startsWith(pages)) {
      void router.loadRouteChunk(route)?.catch(() => undefined);
    }
  }
}

function useOnceSettled(prepare: (router: AnyRouter) => void): void {
  const router = useRouter();
  useEffect(() => {
    const timer = setTimeout(prepare, SETTLED_MS, router);
    return () => clearTimeout(timer);
  }, [router, prepare]);
}

function prepareReader(router: AnyRouter): void {
  prepareShaka();
  countryName(ANY_COUNTRY);
  fetchCode(router, READER_PAGES);
}

const prepareConsole = (router: AnyRouter) => fetchCode(router, CONSOLE_PAGES);

/** Fetches the code of the reader's pages and of the player once the page the app
 * opened on has settled, so that the first opening of each waits for none of it,
 * nor for the country names the browser reads the first time one is asked for. */
export function usePagesAtHand(): void {
  useOnceSettled(prepareReader);
}

/** The same for the pages of the console, once it has been opened. */
export function useConsoleAtHand(): void {
  useOnceSettled(prepareConsole);
}
