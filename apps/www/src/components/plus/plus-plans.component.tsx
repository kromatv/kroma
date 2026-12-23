import { intlLocale } from '@kromatv/i18n';
import { site } from '@kromatv/site-meta';
import { IconCheck } from '@tabler/icons-react';
import { useState } from 'react';
import { Button } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { PlanCard } from '#site/components/plus/plan-card.component';
import { Band } from '#site/components/plus/plus-band.component';
import { PlusEstimate } from '#site/components/plus/plus-estimate.component';
import { PlusPay } from '#site/components/plus/plus-pay.component';
import { WaitingLicence } from '#site/components/plus/waiting-licence.component';
import { textLink } from '#site/components/text-link';
import { displayName } from '#site/lib/display-name';
import { getLocale } from '#site/lib/i18n';
import { listed } from '#site/lib/listed';
import { monthlyUse, planFor, type Watching } from '#site/lib/plus-estimate';
import { type Every, type PlusPlan, type PriceList, yearlySaving } from '#site/lib/plus-plans';
import type { Fetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

const PLACEHOLDERS = ['one', 'two', 'three'];

const GRID = 'mt-4 grid gap-4 lg:grid-cols-3';

const A_FEW: Watching = { filmsAWeek: 10, quality: 'hd' };

const EVERY_PLAN = [
  m.plus_plan_people,
  m.plus_plan_apps,
  m.plus_road_sealed_title,
  m.plus_plan_direct,
];

function EveryPlan() {
  return (
    <ul className="mx-auto mt-10 flex w-fit flex-col gap-x-9 gap-y-3 font-medium sm:flex-row sm:flex-wrap sm:justify-center">
      {EVERY_PLAN.map((line) => (
        <li key={line()} className="flex items-center gap-2.5">
          <IconCheck size={18} stroke={2.6} aria-hidden className="shrink-0" />
          {line()}
        </li>
      ))}
    </ul>
  );
}

function SmallPrint({ soldIn }: Readonly<Pick<PriceList, 'soldIn'>>) {
  const locale = intlLocale(getLocale());
  const countries = soldIn
    .map(displayName('region', locale))
    .sort(new Intl.Collator(locale).compare);
  return (
    <p className="mx-auto mt-10 max-w-3xl text-pretty text-center text-sm leading-relaxed text-muted">
      {m.plus_plans_taxes()}{' '}
      {countries.length > 0 ? m.plus_plans_sold({ countries: listed(countries) }) : null}{' '}
      <L to="/plus/terms" className={textLink}>
        {m.plus_terms_link()}
      </L>
    </p>
  );
}

function Choices({ plans }: Readonly<{ plans: readonly PlusPlan[] }>) {
  const [watching, setWatching] = useState(A_FEW);
  const [every, setEvery] = useState<Every>('year');
  const use = monthlyUse(watching);
  const enough = planFor(plans, use);
  const saving = yearlySaving(plans);
  return (
    <>
      <PlusEstimate watching={watching} onChange={setWatching} />
      {saving === undefined ? null : <PlusPay every={every} saving={saving} onChoose={setEvery} />}
      <ul className={GRID}>
        {plans.map((plan) => (
          <li key={plan.id}>
            <PlanCard plan={plan} every={every} use={use} isEnough={plan === enough} />
          </li>
        ))}
      </ul>
    </>
  );
}

function NotYet({ text }: Readonly<{ text: string }>) {
  return (
    <div className="plus-tile plus-ring mx-auto mt-14 flex max-w-2xl flex-col items-center p-10 text-center sm:p-14">
      <p className="font-display text-2xl font-bold text-text sm:text-3xl">{text}</p>
      <p className="mt-4 text-pretty leading-relaxed text-muted">{m.plus_free_note()}</p>
      <Button href={site.links.installGuide} variant="outline" className="mt-8">
        {m.home_hero_install()}
      </Button>
    </div>
  );
}

function Loading() {
  return (
    <output aria-label={m.plus_plans_loading()}>
      <div className="plus-tile mt-14 h-56 motion-safe:animate-pulse" />
      <div className={GRID}>
        {PLACEHOLDERS.map((id) => (
          <div key={id} className="plus-tile h-[28rem] motion-safe:animate-pulse" />
        ))}
      </div>
    </output>
  );
}

function Prices({ prices }: Readonly<{ prices: Fetched<PriceList> }>) {
  if (prices.kind === 'loading') {
    return <Loading />;
  }
  if (prices.kind === 'ready' && prices.value.plans.length > 0) {
    return (
      <>
        <Choices plans={prices.value.plans} />
        <EveryPlan />
        <SmallPrint soldIn={prices.value.soldIn} />
      </>
    );
  }
  return <NotYet text={prices.kind === 'failed' ? m.plus_plans_failed() : m.plus_plans_soon()} />;
}

export interface PlusPlansProps {
  id: string;
  prices: Fetched<PriceList>;
}

/** The plans on sale with their prices, as the licence service gives them. */
export function PlusPlans({ id, prices }: Readonly<PlusPlansProps>) {
  return (
    <section id={id} className="scroll-mt-16 py-16 sm:py-24">
      <Container>
        <Band heading={m.plus_plans_heading()} lead={m.plus_plans_lead()} />
        <WaitingLicence />
        <Prices prices={prices} />
      </Container>
    </section>
  );
}
