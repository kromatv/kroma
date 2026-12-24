import { createFileRoute } from '@tanstack/react-router';
import { Container } from '#site/components/container.component';
import { PlusHelp } from '#site/components/plus/plus-help.component';
import { PlusStage } from '#site/components/plus/plus-stage.component';
import { RecoverPanel } from '#site/components/plus/recover-panel.component';
import { getLocale } from '#site/lib/i18n';
import { unlistedSeo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/recover')({
  staticData: { stage: true },
  head: () =>
    unlistedSeo({
      lang: getLocale(),
      title: 'KROMA+',
      description: m.plus_lost_lead(),
      path: '/plus/recover',
      card: 'plus',
    }),
  component: Recover,
});

function Recover() {
  return (
    <PlusStage>
      <Container size="prose">
        <div className="py-16 sm:py-24">
          <RecoverPanel />
          <PlusHelp />
        </div>
      </Container>
    </PlusStage>
  );
}
