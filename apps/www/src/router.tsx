import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { BrokenPage } from '#site/components/broken-page.component';
import { NotFound } from '#site/components/not-found.component';
import { deLocalizeUrl, localizeUrl } from '#site/paraglide/runtime';
import { routeTree } from '#site/routeTree.gen';

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultErrorComponent: BrokenPage,
    defaultNotFoundComponent: NotFound,
    // The routes have no locale: `input` strips the prefix, `output` puts it back.
    rewrite: {
      input: ({ url }) => deLocalizeUrl(url),
      output: ({ url }) => localizeUrl(url),
    },
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
