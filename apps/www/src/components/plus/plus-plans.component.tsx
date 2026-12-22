import { intlLocale } from '@kromatv/i18n';
import { Container } from '#site/components/container.component';
import { BandHeading } from '#site/components/home/heading.component';
import { L } from '#site/components/localized-link';
import { Card } from '#site/components/stats/card.component';
import { displayName } from '#site/lib/display-name';
import { getLocale } from '#site/lib/i18n';
import {
  fetchPlusPlans,
  type PlusPlan,
  plusPlanFigures,
  type PriceList,
} from '#site/lib/plus-plans';
import { type Fetched, useFetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

const PLACEHOLDERS = ['one', 'two', 'three'];

const GRID = 'mt-10 grid gap-4 md:grid-cols-3';

function PlanCard({ plan }: Readonly<{ plan: PlusPlan }>) {
  const { count, size, speed, price } = plusPlanFigures(plan, intlLocale(getLocale()));
  return (
    <Card className="h-full">
      <h3 className="font-display text-lg font-bold text-text">
        {m.plus_plan_accounts({ count })}
      </h3>
      <p className="mt-3 font-display text-3xl font-extrabold text-text">
        {m.plus_plan_price({ price })}
      </p>
      <ul className="mt-5 flex flex-col gap-2 border-t border-border pt-5 text-sm text-muted">
        <li>{m.plus_plan_traffic({ size })}</li>
        <li>{m.plus_plan_speed({ speed })}</li>
      </ul>
    </Card>
  );
}

function SoldIn({ codes }: Readonly<{ codes: readonly string[] }>) {
  const countries = codes.map(displayName('region', intlLocale(getLocale()))).join(', ');
  return (
    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-dim">
      {m.plus_plans_sold_in({ countries })}
    </p>
  );
}

function OnSale({ plans, soldIn }: Readonly<PriceList>) {
  return (
    <>
      <ul className={GRID}>
        {plans.map((plan) => (
          <li key={plan.id}>
            <PlanCard plan={plan} />
          </li>
        ))}
      </ul>
      <p className="mt-6 max-w-2xl text-sm leading-relaxed text-dim">{m.plus_plans_note()}</p>
      {soldIn.length > 0 ? <SoldIn codes={soldIn} /> : null}
      <p className="mt-6 max-w-2xl leading-relaxed text-text">{m.plus_plans_buy()}</p>
      <L
        to="/plus/terms"
        className="mt-3 inline-block text-sm font-semibold text-accent-text hover:underline"
      >
        {m.plus_terms_link()}
      </L>
    </>
  );
}

function Prices({ state }: Readonly<{ state: Fetched<PriceList> }>) {
  if (state.kind === 'loading') {
    return (
      <output aria-label={m.plus_plans_loading()} className={GRID}>
        {PLACEHOLDERS.map((id) => (
          <div key={id} className="h-52 rounded-2xl bg-wash motion-safe:animate-pulse" />
        ))}
      </output>
    );
  }
  if (state.kind === 'ready' && state.value.plans.length > 0) {
    return <OnSale {...state.value} />;
  }
  return (
    <p className="mt-10 text-lg text-text">
      {state.kind === 'failed' ? m.plus_plans_failed() : m.plus_plans_soon()}
    </p>
  );
}

export function PlusPlans({ id }: Readonly<{ id: string }>) {
  const state = useFetched(fetchPlusPlans);
  return (
    <section id={id} className="scroll-mt-24 py-12 sm:py-16">
      <Container>
        <div className="max-w-2xl">
          <BandHeading eyebrow={m.plus_plans_eyebrow()} heading={m.plus_plans_heading()} />
          <p className="mt-4 text-pretty leading-relaxed text-muted">{m.plus_plans_lead()}</p>
        </div>
        <Prices state={state} />
      </Container>
    </section>
  );
}
