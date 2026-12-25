import appCss from '@kromatv/ui/css?url';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext } from '@tanstack/react-router';
import { type ReactNode, useDeferredValue } from 'react';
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
      // viewport-fit=cover gives `env(safe-area-inset-*)` a value on an iPhone.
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
      // The shell preloads the faces: stated here too, they emit a second pair of tags.
      { rel: 'stylesheet', href: appCss },
      // The PNG is for Safari.
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      // iOS allows Web Push from a home-screen install only, which needs the manifest.
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
    styles: [{ href: 'kroma-boot', precedence: 'default', children: BOOT_SCREEN_CSS }],
  }),
  shellComponent: RootShell,
});

function RootShell({ children }: Readonly<{ children: ReactNode }>) {
  const { runtime } = Route.useRouteContext();
  const started = useDeferredValue(true, false);
  return <RootDocument runtime={runtime}>{started ? children : null}</RootDocument>;
}
