import { createFileRoute } from '@tanstack/react-router';
import { PlusDoor } from '#site/components/plus/plus-door.component';
import { PlusFinale } from '#site/components/plus/plus-finale.component';
import { PlusHero } from '#site/components/plus/plus-hero.component';
import { PlusKnowledge } from '#site/components/plus/plus-knowledge.component';
import { PlusMoments } from '#site/components/plus/plus-moments.component';
import { PlusPlans } from '#site/components/plus/plus-plans.component';
import { PlusPromises } from '#site/components/plus/plus-promises.component';
import { PlusQuestions } from '#site/components/plus/plus-questions.component';
import { PlusStage } from '#site/components/plus/plus-stage.component';
import { PlusSteps } from '#site/components/plus/plus-steps.component';
import { PlusWays } from '#site/components/plus/plus-ways.component';
import { getLocale } from '#site/lib/i18n';
import { fetchPlusPlans } from '#site/lib/plus-plans';
import { unlistedSeo } from '#site/lib/seo';
import { useFetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/')({
  staticData: { stage: true },
  head: () =>
    unlistedSeo({
      lang: getLocale(),
      title: 'KROMA+',
      description: m.plus_head_description(),
      path: '/plus',
      card: 'plus',
    }),
  component: Plus,
});

const PLANS = 'plans';
const DOOR = 'door';

function Plus() {
  const prices = useFetched(fetchPlusPlans);
  return (
    <PlusStage>
      <PlusHero plansId={PLANS} doorId={DOOR} prices={prices} />
      <PlusDoor id={DOOR} />
      <PlusMoments />
      <PlusPlans id={PLANS} prices={prices} />
      <PlusPromises />
      <PlusKnowledge />
      <PlusSteps />
      <PlusWays />
      <PlusQuestions prices={prices} />
      <PlusFinale plansId={PLANS} prices={prices} />
    </PlusStage>
  );
}
