import { site } from '@kromatv/site-meta';
import { IconMail } from '@tabler/icons-react';
import { createFileRoute } from '@tanstack/react-router';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { Container } from '#site/components/container.component';
import { OrderPanel } from '#site/components/plus/order-panel.component';
import { PlusStage } from '#site/components/plus/plus-stage.component';
import { getLocale } from '#site/lib/i18n';
import { unlistedSeo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/thanks')({
  head: () =>
    unlistedSeo({
      lang: getLocale(),
      title: 'KROMA+',
      description: m.plus_head_description(),
      path: '/plus/thanks',
    }),
  component: Thanks,
});

function Thanks() {
  return (
    <PlusStage>
      <Container size="prose">
        <div className="py-16 sm:py-24">
          <OrderPanel />
          <p className="mx-auto mt-10 max-w-xl text-pretty text-center text-sm leading-relaxed text-dim">
            {m.plus_thanks_receipt()}
          </p>
          <div className="mx-auto mt-12 max-w-xl">
            <ContactCard
              icon={IconMail}
              title={m.plus_thanks_help_title()}
              description={m.plus_thanks_help_body()}
              action={site.email.support}
              href={`mailto:${site.email.support}`}
            />
          </div>
        </div>
      </Container>
    </PlusStage>
  );
}
