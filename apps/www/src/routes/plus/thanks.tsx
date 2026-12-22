import { site } from '@kromatv/site-meta';
import { IconMail } from '@tabler/icons-react';
import { createFileRoute } from '@tanstack/react-router';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { PageShell } from '#site/components/contact/page-shell.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/thanks')({
  head: () => {
    const head = seo({
      lang: getLocale(),
      title: 'KROMA+',
      description: m.plus_head_description(),
      path: '/plus/thanks',
    });
    return { ...head, meta: [...head.meta, { name: 'robots', content: 'noindex' }] };
  },
  component: Thanks,
});

function Thanks() {
  return (
    <PageShell
      size="prose"
      eyebrow="KROMA+"
      title={m.plus_thanks_title()}
      intro={m.plus_thanks_intro()}
    >
      <p className="mt-6 leading-relaxed text-muted">{m.plus_thanks_receipt()}</p>
      <div className="mt-12">
        <ContactCard
          icon={IconMail}
          title={m.plus_thanks_help_title()}
          description={m.plus_thanks_help_body()}
          action={site.email.support}
          href={`mailto:${site.email.support}`}
        />
      </div>
    </PageShell>
  );
}
