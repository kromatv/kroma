import { directionOf } from '@kromatv/i18n';
import { site } from '@kromatv/site-meta';
import schibstedLatin from '@kromatv/ui/src/assets/fonts/schibsted-grotesk-latin.woff2?url';
import hankenLatin from '@kromatv/ui/src/assets/fonts/hanken-grotesk-latin.woff2?url';
import { colors } from '@kromatv/ui/tokens';
import { createRootRoute, HeadContent, Scripts, useMatches } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { SiteFooter } from '#site/components/site-footer.component';
import { SiteHeader } from '#site/components/site-header.component';
import { useLang } from '#site/lib/i18n';
import { THEME_BOOTSTRAP } from '#site/lib/theme';
import appCss from '#site/styles.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: colors.bg },
      // No og:* here: Open Graph is keyed by `property`, not `name`, and
      // seo() already emits the real `property="og:site_name"` per page.
      { title: site.name },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
    ],
  }),
  shellComponent: RootDocument,
});

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** The page is a dark room, whatever ground the reader chose. */
    stage?: true;
  }
}

const STAGE = { 'data-theme': 'dark', className: 'stage' } as const;

function useGround() {
  const isStage = useMatches({
    select: (matches) =>
      matches.length === 1 ||
      matches.some(({ staticData, status }) => staticData.stage || status === 'notFound'),
  });
  return isStage ? STAGE : undefined;
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const lang = useLang();
  const ground = useGround();
  // React hoists a `data-precedence` stylesheet to the top of the head, and a
  // <link rel="preload"> rendered through <HeadContent> is not hoisted at all,
  // so the route's own links land after the stylesheet. `preload()` puts the
  // face in React's font bucket, which is emitted first. `font-display:
  // optional` has no swap period, so arriving late is the same as never.
  for (const href of [hankenLatin, schibstedLatin]) {
    preload(href, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }
  return (
    // The ground is stamped on this element by the script below, before React
    // hydrates and from a cookie no prerendered document could have read. The
    // attribute React renders is therefore always one short, and saying so is
    // what stops it reporting a mismatch it cannot fix.
    <html lang={lang} dir={directionOf(lang)} suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* oxlint-disable-next-line react/no-danger -- a literal, and it has to run before the first paint */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="bg-bg text-text antialiased">
        <div {...ground}>
          <div className="flex min-h-screen flex-col overflow-x-clip bg-bg text-text">
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </div>
        </div>
        <Scripts />
      </body>
    </html>
  );
}
