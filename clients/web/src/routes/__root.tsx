import appCss from '@kromatv/ui/css?url';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { RootDocument } from '#web/app/root-document.component';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { BOOT_SCREEN_CSS } from '#web/shared/ui/page/boot-screen.component';

export interface RouterContext {
  queryClient: QueryClient;
  runtime: WebRuntime;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      // viewport-fit=cover extends the canvas under the iPhone notch/home
      // indicator so `env(safe-area-inset-*)` paddings (player, topbar) apply.
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'description', content: 'Your media library, everywhere.' },
      { property: 'og:site_name', content: 'KROMA' },
      { property: 'og:title', content: 'KROMA' },
      { property: 'og:description', content: 'Your media library, everywhere.' },
      { property: 'og:image', content: 'https://kroma.tv/cards/home.jpg' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { title: 'KROMA' },
    ],
    links: [
      // The two font faces are preloaded from the shell instead (see below):
      // stated here as well, they emit a second, duplicate pair of tags.
      { rel: 'stylesheet', href: appCss },
      // The chromatic-wheel symbol; SVG first, PNG fallback for Safari & co.
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      // Makes the app installable which is also what unlocks Web Push on iOS,
      // where notifications only work from a home-screen install.
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
    styles: [{ href: 'kroma-boot', precedence: 'default', children: BOOT_SCREEN_CSS }],
  }),
  shellComponent: RootShell,
});

function RootShell({ children }: Readonly<{ children: ReactNode }>) {
  const { runtime } = Route.useRouteContext();
  return <RootDocument runtime={runtime}>{children}</RootDocument>;
}
