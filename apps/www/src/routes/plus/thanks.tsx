import { createFileRoute } from '@tanstack/react-router';
import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { OrderPanel } from '#site/components/plus/order-panel.component';
import { PlusHelp } from '#site/components/plus/plus-help.component';
import { PlusStage } from '#site/components/plus/plus-stage.component';
import { textLink } from '#site/components/text-link';
import { getLocale } from '#site/lib/i18n';
import { unlistedSeo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/thanks')({
  staticData: { stage: true },
  head: () =>
    unlistedSeo({
      lang: getLocale(),
      title: 'KROMA+',
      description: m.plus_head_description(),
      path: '/plus/thanks',
      card: 'plus',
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
          <p className="mt-4 text-center text-sm">
            <L to="/plus/recover" className={textLink}>
              {m.plus_lost_link()}
            </L>
          </p>
          <PlusHelp />
        </div>
      </Container>
    </PlusStage>
  );
}
