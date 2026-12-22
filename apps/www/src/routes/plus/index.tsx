import { createFileRoute } from '@tanstack/react-router';
import { PlusCompare } from '#site/components/plus/plus-compare.component';
import { PlusFinale } from '#site/components/plus/plus-finale.component';
import { PlusHero } from '#site/components/plus/plus-hero.component';
import { PlusKnowledge } from '#site/components/plus/plus-knowledge.component';
import { PlusMoments } from '#site/components/plus/plus-moments.component';
import { PlusPlans } from '#site/components/plus/plus-plans.component';
import { PlusPromises } from '#site/components/plus/plus-promises.component';
import { PlusQuestions } from '#site/components/plus/plus-questions.component';
import { PlusStage } from '#site/components/plus/plus-stage.component';
import { PlusSteps } from '#site/components/plus/plus-steps.component';
import { getLocale } from '#site/lib/i18n';
import { unlistedSeo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/')({
  staticData: { stage: true },
  head: () =>
    unlistedSeo({
      lang: getLocale(),
      title: 'KROMA+',
      description: m.plus_head_description(),
      path: '/plus',
    }),
  component: Plus,
});

const PLANS = 'plans';
const STEPS = 'steps';

function Plus() {
  return (
    <PlusStage>
      <PlusHero plansId={PLANS} stepsId={STEPS} />
      <PlusMoments />
      <PlusKnowledge />
      <PlusSteps id={STEPS} />
      <PlusPlans id={PLANS} />
      <PlusPromises />
      <PlusCompare />
      <PlusQuestions />
      <PlusFinale plansId={PLANS} />
    </PlusStage>
  );
}
