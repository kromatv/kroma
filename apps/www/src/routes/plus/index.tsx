import { createFileRoute } from '@tanstack/react-router';
import { PlusHero } from '#site/components/plus/plus-hero.component';
import { PlusKnowledge } from '#site/components/plus/plus-knowledge.component';
import { PlusPlans } from '#site/components/plus/plus-plans.component';
import { PlusQuestions } from '#site/components/plus/plus-questions.component';
import { PlusRoad } from '#site/components/plus/plus-road.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/plus/')({
  head: () =>
    seo({
      lang: getLocale(),
      title: 'KROMA+',
      description: m.plus_head_description(),
      path: '/plus',
    }),
  component: Plus,
});

const PLANS = 'plans';

function Plus() {
  return (
    <>
      <PlusHero plansId={PLANS} />
      <PlusRoad />
      <PlusKnowledge />
      <PlusPlans id={PLANS} />
      <PlusQuestions />
    </>
  );
}
