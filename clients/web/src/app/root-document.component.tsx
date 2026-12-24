import { ConfirmHost, classes, KitProvider, styles, Toaster, useStyles } from '@kromatv/ui/kit';
import hankenLatin from '@kromatv/ui/src/assets/fonts/hanken-grotesk-latin.woff2?url';
import schibstedLatin from '@kromatv/ui/src/assets/fonts/schibsted-grotesk-latin.woff2?url';
import { QueryClientProvider } from '@tanstack/react-query';
import { HeadContent, Scripts } from '@tanstack/react-router';
import { lazy, type ReactNode, Suspense } from 'react';
import { preload } from 'react-dom';
import { AppProviders } from '#web/app/app-providers.component';
import { copyText } from '#web/shared/lib/device/copy-text';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { BlurPreferenceProvider } from '#web/shared/lib/settings/blur-pref';

// Dev-only: lazy so the devtools bundle never ships in the packaged SPA.
const ReactQueryDevtools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })),
    )
  : () => null;

const BROWSER_KIT = { formFactor: 'browser', ground: 'dark', copyText } as const;

const sDefinition = styles({
  toasts: { position: 'fixed', inset: 0, zIndex: 90, pointerEvents: 'none' },
});

// React hoists a `data-precedence` stylesheet to the top of the head, and a
// <link rel="preload"> rendered through <HeadContent> is not hoisted at all,
// so the route's own links land after the stylesheet and every modulepreload.
// `preload()` puts the face in React's font bucket, which is emitted first.
// `font-display: optional` has no swap period, so arriving late is the same
// as never arriving.
function preloadFonts() {
  for (const href of [hankenLatin, schibstedLatin]) {
    preload(href, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }
}

interface RootDocumentProps {
  runtime: WebRuntime;
  children: ReactNode;
}

/** The whole page: the document the server prerenders, the app around the
 * routes, and what is drawn over them. */
export function RootDocument({ runtime, children }: Readonly<RootDocumentProps>) {
  const s = useStyles(sDefinition);
  preloadFonts();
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
            <QueryClientProvider client={runtime.queryClient}>
              <ConfirmHost>
                <AppProviders runtime={runtime}>{children}</AppProviders>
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
