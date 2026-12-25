import { createFileRoute } from '@tanstack/react-router';
import { NotFound } from '#site/components/not-found.component';
import { getLocale } from '#site/lib/i18n';
import { unlistedSeo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

// The prerenderer writes no answer that is not ok, so `defaultNotFoundComponent` alone leaves no
// 404.html and Cloudflare serves the home page. See wrangler.jsonc.
export const Route = createFileRoute('/404')({
  staticData: { stage: true },
  head: () => unlistedSeo({ lang: getLocale(), title: m.notfound_code(), path: '/404' }),
  component: NotFound,
});
