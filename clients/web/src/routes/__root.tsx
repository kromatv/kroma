import {
  type AppPlatform,
  AppPlatformContext,
  type PageGuttersProps,
  type PagePadding,
} from '@kromatv/app';
import appCss from '@kromatv/ui/css?url';
import { ConfirmHost, classes, KitProvider, styles, Toaster, useStyles } from '@kromatv/ui/kit';
import bricolageLatin from '@kromatv/ui/src/assets/fonts/bricolage-grotesque-latin.woff2?url';
import hankenLatin from '@kromatv/ui/src/assets/fonts/hanken-grotesk-latin.woff2?url';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';

import {
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  useRouter,
} from '@tanstack/react-router';
import { lazy, type ReactNode, Suspense, useMemo } from 'react';
import { preload } from 'react-dom';
import type { ViewStyle } from 'react-native';
import { NotificationBell } from '#web/features/notifications/panel.component';
import { ModuleHostProvider } from '#web/modules/module-host-provider.component';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { AuthProvider } from '#web/shared/lib/providers/auth';
import { BlurPreferenceProvider } from '#web/shared/lib/settings/blur-pref';
import { browserCallMedia } from '#web/shared/lib/call/browser-call-media';
import { FacePicture } from '#web/shared/lib/call/face-picture.component';
import { CommandMenuProvider } from '#web/shared/lib/commands/command-menu';
import { imageUrl } from '#web/shared/lib/connection/api';
import { TabInFront } from '#web/shared/lib/device/tab-in-front.component';
import { DirectConnectionProvider } from '#web/shared/lib/connection/direct-connection';
import { LocaleProvider } from '#web/shared/lib/providers/locale.component';
import { MyListMark, MyListProvider } from '#web/shared/lib/providers/mylist';
import { ReactionsProvider } from '#web/shared/lib/providers/reactions';
import { WatchedProvider } from '#web/shared/lib/providers/watched';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { BOOT_SCREEN_CSS, BootScreen } from '#web/shared/ui/page/boot-screen.component';
import { CompatGate } from '#web/shared/ui/connection/compat-gate.component';
import { KidsLook } from '#web/shared/ui/accounts/kids-look.component';
import { CommandMenuButton } from '#web/shared/ui/commands/command-menu-button.component';
import { NavActionsProvider } from '#web/shared/ui/navigation/nav-actions';
import { PlayLink, PlayPress } from '#web/shared/ui/navigation/play-link.component';
import { openRoom, watchInRoom } from '#web/shared/ui/navigation/room-navigation';
import { PAGE_GUTTER, PAGE_TOP } from '#web/shared/ui/page/page';
import { EdgeDock } from '#web/shared/ui/page/edge-dock.component';
import {
  BrowserTitleMenu,
  openTitle,
  TitleLink,
} from '#web/shared/ui/navigation/title-link.component';

// Dev-only: lazy so the devtools bundle never ships in the packaged SPA.
const ReactQueryDevtools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })),
    )
  : () => null;

const NAV_ACTIONS = (
  <>
    <CommandMenuButton />
    <NotificationBell />
  </>
);

const loadCommandMenu = () =>
  import('#web/command-menu.component').then((menu) => menu.CommandMenu);

const BROWSER_KIT = { formFactor: 'browser', ground: 'dark' } as const;

const sDefinition = styles({
  toasts: { position: 'fixed', inset: 0, zIndex: 90, pointerEvents: 'none' },
});

export interface RouterContext {
  queryClient: QueryClient;
  runtime: WebRuntime;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  // No apiBase injection: the SPA resolves the API origin at runtime (same origin
  // in the packaged build, VITE_KROMA_SERVER in dev see lib/api `apiBase`).
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      // viewport-fit=cover extends the canvas under the iPhone notch/home
      // indicator so `env(safe-area-inset-*)` paddings (player, topbar) apply.
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'description', content: 'Your media library, everywhere.' },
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
  shellComponent: RootDocument,
});

const PADDED_BY_THE_PAGE: ViewStyle = {};

const PAGE_PADDING: PagePadding = { top: PAGE_TOP, side: PAGE_GUTTER };

function PaddedPage({ children }: Readonly<PageGuttersProps>) {
  return children(PADDED_BY_THE_PAGE);
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const { runtime, queryClient } = Route.useRouteContext();
  const s = useStyles(sDefinition);
  const router = useRouter();
  const appPlatform = useMemo<AppPlatform>(
    () => ({
      imageUrl,
      client: runtime.client,
      callMedia: browserCallMedia(),
      FacePicture,
      TitleLink,
      openTitle: (target) => openTitle(router, target),
      PageGutters: PaddedPage,
      pagePadding: PAGE_PADDING,
      PlayLink,
      PlayPress,
      MyList: MyListMark,
      PageInFront: TabInFront,
      EdgeDock,
      TitleMenu: BrowserTitleMenu,
      openRoom: (room) => openRoom(router, room),
      watchInRoom: (room) => watchInRoom(router, room),
    }),
    [runtime.client, router],
  );

  // React hoists a `data-precedence` stylesheet to the top of the head, and a
  // <link rel="preload"> rendered through <HeadContent> is not hoisted at all,
  // so the route's own links land after the stylesheet and every modulepreload.
  // `preload()` puts the face in React's font bucket, which is emitted first.
  // `font-display: optional` has no swap period, so arriving late is the same
  // as never arriving.
  for (const href of [hankenLatin, bricolageLatin]) {
    preload(href, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }
  return (
    // `lang` is the SSR default; LocaleProvider updates it client-side to match
    // the active locale (account preference → device → browser).
    // The app is dark-only for now: an unstamped root is the `system` choice and
    // would follow prefers-color-scheme into a light palette nothing here has
    // been designed against.
    <html lang="fr" data-theme={BROWSER_KIT.ground}>
      <head>
        <HeadContent />
      </head>
      <body>
        <KitProvider config={BROWSER_KIT}>
          <BlurPreferenceProvider>
            <QueryClientProvider client={queryClient}>
              <ConfirmHost>
                <WebRuntimeProvider value={runtime}>
                  <AuthProvider>
                    <KidsLook />
                    <DirectConnectionProvider>
                      <WatchedProvider>
                        <MyListProvider>
                          <ReactionsProvider>
                            <LocaleProvider>
                              <ModuleHostProvider>
                                <CommandMenuProvider load={loadCommandMenu}>
                                  <NavActionsProvider actions={NAV_ACTIONS}>
                                    <BootScreen>
                                      <AppPlatformContext value={appPlatform}>
                                        <CompatGate>{children}</CompatGate>
                                      </AppPlatformContext>
                                    </BootScreen>
                                  </NavActionsProvider>
                                </CommandMenuProvider>
                              </ModuleHostProvider>
                            </LocaleProvider>
                          </ReactionsProvider>
                        </MyListProvider>
                      </WatchedProvider>
                    </DirectConnectionProvider>
                  </AuthProvider>
                </WebRuntimeProvider>

                <div className={classes(s.toasts)}>
                  <Toaster position="bottom-center" inset={{ x: 16, y: 24 }} />
                </div>
                <Suspense fallback={null}>
                  <ReactQueryDevtools buttonPosition="bottom-left" />
                </Suspense>
              </ConfirmHost>
            </QueryClientProvider>
          </BlurPreferenceProvider>
        </KitProvider>
        <Scripts />
      </body>
    </html>
  );
}
