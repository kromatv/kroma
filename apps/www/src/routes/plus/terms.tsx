import { site } from '@kromatv/site-meta';
import { createFileRoute } from '@tanstack/react-router';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { PageShell } from '#site/components/contact/page-shell.component';
import { getLocale, useLang } from '#site/lib/i18n';
import { getLegalDoc } from '#site/lib/legal';
import { unlistedSeo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/terms')({
  head: () =>
    unlistedSeo({
      lang: getLocale(),
      title: m.plus_terms_link(),
      description: m.plus_terms_head_description(),
      path: '/plus/terms',
      card: 'plus',
    }),
  component: Terms,
});

function Terms() {
  const terms = getLegalDoc('plus-terms', useLang());
  return (
    <PageShell
      title={m.plus_terms_link()}
      updated={m.plus_terms_updated()}
      intro={m.plus_terms_intro()}
    >
      <div className="prose-kroma mt-12">{terms}</div>
      <div className="mt-14">
        <ContactCard
          title={m.support_email_title()}
          description={m.support_email_body()}
          action={site.email.support}
          href={`mailto:${site.email.support}`}
        />
      </div>
    </PageShell>
  );
}
