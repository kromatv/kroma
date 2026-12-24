import { type ShareCard, shareCardUrl, site } from '@kromatv/site-meta';
import { KitProvider } from '@kromatv/ui/kit';
import schibstedLatin from '@kromatv/ui/src/assets/fonts/schibsted-grotesk-latin.woff2?url';
import hankenLatin from '@kromatv/ui/src/assets/fonts/hanken-grotesk-latin.woff2?url';
import { HeadContent, Scripts } from '@tanstack/react-router';
import { type JSX, type ReactNode, useMemo, useSyncExternalStore } from 'react';
import { preload } from 'react-dom';
import { visitorGround } from './site-ground';
import { visitorWidth, widthStamp } from './site-width';

const SITE_KIT = { formFactor: 'browser', entry: { size: 'md' } } as const;

const unchanging = () => () => {};

interface SharedLink {
  title: string;
  description: string;
  card: ShareCard;
}

const sharedLink = ({ title, description, card }: SharedLink) => [
  { property: 'og:type', content: 'website' },
  { property: 'og:site_name', content: site.name },
  { property: 'og:title', content: title },
  { property: 'og:description', content: description },
  { property: 'og:image', content: shareCardUrl(card) },
  { name: 'twitter:card', content: 'summary_large_image' },
];

/**
 * The `<head>` every KROMA site shares - font preloads, stylesheet, favicon and what a shared
 * link shows - around this site's own `title`, `description`, `card` and any extra `links`.
 */
export function siteHead({
  title,
  description,
  card,
  appCss,
  links = [],
}: Readonly<
  SharedLink & {
    appCss: string;
    links?: readonly JSX.IntrinsicElements['link'][];
  }
>) {
  return {
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#0A0A0C' },
      { title },
      { name: 'description', content: description },
      ...sharedLink({ title, description, card }),
    ],
    links: [
      // The faces are preloaded from <SiteDocument> instead, which is the only
      // way they land ahead of the stylesheet; stated here as well they emit a
      // second, duplicate pair of tags.
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      ...links,
    ],
  };
}

/** The `<html>` shell every KROMA site renders into. */
export function SiteDocument({ children }: Readonly<{ children: ReactNode }>) {
  // React hoists a `data-precedence` stylesheet to the top of the head, and a
  // <link rel="preload"> rendered through <HeadContent> is not hoisted at all,
  // so `siteHead`'s links land after the stylesheet and every modulepreload.
  // `preload()` puts the face in React's font bucket, which is emitted first.
  // `font-display: optional` has no swap period, so arriving late is the same
  // as never arriving.
  for (const href of [hankenLatin, schibstedLatin]) {
    preload(href, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }
  const ground = visitorGround();
  const hydrated = useSyncExternalStore(
    unchanging,
    () => true,
    () => false,
  );
  const width = hydrated ? undefined : visitorWidth();
  const kit = useMemo(
    () => ({ ...SITE_KIT, ground, ...(width === undefined ? {} : { designWidth: width }) }),
    [ground, width],
  );
  return (
    <html lang="en" suppressHydrationWarning {...widthStamp(width)}>
      <head>
        <HeadContent />
      </head>
      <body>
        <KitProvider config={kit}>{children}</KitProvider>
        <Scripts />
      </body>
    </html>
  );
}
