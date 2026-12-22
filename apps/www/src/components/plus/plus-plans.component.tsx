import { intlLocale } from '@kromatv/i18n';
import { site } from '@kromatv/site-meta';
import { IconChevronDown } from '@tabler/icons-react';
import { Button } from '#site/components/button.component';
import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { PlanCard } from '#site/components/plus/plan-card.component';
import { Band } from '#site/components/plus/spectrum-heading.component';
import { WaitingLicence } from '#site/components/plus/waiting-licence.component';
import { displayName } from '#site/lib/display-name';
import { getLocale } from '#site/lib/i18n';
import { fetchPlusPlans, type PriceList } from '#site/lib/plus-plans';
import { type Fetched, useFetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

const PLACEHOLDERS = ['one', 'two', 'three'];

const GRID = 'mt-14 grid gap-4 md:grid-cols-3';

function listed(names: readonly string[]) {
  return new Intl.ListFormat(intlLocale(getLocale())).format(names);
}

function Currencies({ plans }: Readonly<Pick<PriceList, 'plans'>>) {
  const codes = new Set(plans.flatMap(({ yearly }) => yearly.currencies));
  const currencies = listed(Array.from(codes, (code) => code.toUpperCase()));
  return <p>{m.plus_plans_currencies({ currencies })}</p>;
}

function SoldIn({ codes }: Readonly<{ codes: readonly string[] }>) {
  const locale = intlLocale(getLocale());
  const countries = codes
    .map(displayName('region', locale))
    .sort(new Intl.Collator(locale).compare);
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-muted transition-colors hover:text-text [&::-webkit-details-marker]:hidden">
        {m.plus_plans_countries({ count: String(codes.length) })}
        <IconChevronDown
          size={16}
          stroke={2.2}
          aria-hidden
          className="transition-transform duration-200 ease-out group-open:rotate-180"
        />
      </summary>
      <p className="mt-3">{listed(countries)}</p>
      <p className="mt-3">{m.plus_plans_elsewhere()}</p>
    </details>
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
      <p className="mx-auto mt-10 max-w-2xl text-pretty text-center text-lg text-text">
        {m.plus_plans_buy()}
      </p>
      <div className="mx-auto mt-5 flex max-w-2xl flex-col items-center gap-3 text-pretty text-center text-sm leading-relaxed text-dim">
        <p>{m.plus_plans_note()}</p>
        <Currencies plans={plans} />
        {soldIn.length > 0 ? <SoldIn codes={soldIn} /> : null}
        <L to="/plus/terms" className="font-semibold text-accent-text hover:underline">
          {m.plus_terms_link()}
        </L>
      </div>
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

function Prices({ state }: Readonly<{ state: Fetched<PriceList> }>) {
  if (state.kind === 'loading') {
    return (
      <output aria-label={m.plus_plans_loading()} className={GRID}>
        {PLACEHOLDERS.map((id) => (
          <div key={id} className="plus-tile h-[26rem] motion-safe:animate-pulse" />
        ))}
      </output>
    );
  }
  if (state.kind === 'ready' && state.value.plans.length > 0) {
    return <OnSale {...state.value} />;
  }
  return <NotYet text={state.kind === 'failed' ? m.plus_plans_failed() : m.plus_plans_soon()} />;
}

/** The plans on sale with their prices, as the licence service gives them. */
export function PlusPlans({ id }: Readonly<{ id: string }>) {
  const state = useFetched(fetchPlusPlans);
  return (
    <section id={id} className="scroll-mt-16 py-16 sm:py-24">
      <Container>
        <Band
          eyebrow={m.plus_plans_eyebrow()}
          heading={m.plus_plans_heading()}
          lead={m.plus_plans_lead()}
        />
        <WaitingLicence />
        <Prices state={state} />
      </Container>
    </section>
  );
}
