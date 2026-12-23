import { currencyFor, deviceLanguageTags, intlLocale } from '@kromatv/i18n';
import { IconCheck } from '@tabler/icons-react';
import { useId } from 'react';
import { buttonClass } from '#site/components/button.component';
import { BuyButton } from '#site/components/plus/buy-button.component';
import { getLocale } from '#site/lib/i18n';
import { type PlusPlan, plusPlanFigures } from '#site/lib/plus-plans';
import { m } from '#site/paraglide/messages';

const FOR: Readonly<Record<string, (() => string) | undefined>> = {
  'plus-home': m.plus_plan_for_household,
  'plus-family': m.plus_plan_for_family,
  'plus-circle': m.plus_plan_for_circle,
};

const FEATURED = 'plus-family';

type Figures = ReturnType<typeof plusPlanFigures>;

function Included({ films, speed, count }: Readonly<Pick<Figures, 'films' | 'speed' | 'count'>>) {
  const lines = [
    m.plus_plan_films({ films }),
    m.plus_plan_speed({ speed, count }),
    m.plus_plan_people(),
    m.plus_road_sealed_title(),
    m.plus_plan_direct(),
    m.plus_plan_apps(),
  ];
  return (
    <ul className="mt-7 flex flex-col gap-3 border-t border-white/10 pt-7 text-[0.95rem] text-muted">
      {lines.map((line) => (
        <li key={line} className="flex items-start gap-3">
          <IconCheck size={18} stroke={2.6} aria-hidden className="mt-0.5 shrink-0 text-text" />
          {line}
        </li>
      ))}
    </ul>
  );
}

function Unavailable({ describedBy }: Readonly<{ describedBy: string }>) {
  return (
    <button
      type="button"
      disabled
      aria-describedby={describedBy}
      className={buttonClass({ variant: 'outline', className: 'mt-7 w-full' })}
    >
      {m.plus_buy_unavailable()}
    </button>
  );
}

/** One plan with its price, the middle one ringed. */
export function PlanCard({ plan }: Readonly<{ plan: PlusPlan }>) {
  const id = useId();
  const isFeatured = plan.id === FEATURED;
  const { size, price, monthly, ...included } = plusPlanFigures(plan, {
    locale: intlLocale(getLocale()),
    currency: currencyFor(plan.yearly.currencies, deviceLanguageTags()),
  });
  return (
    <article className={`plus-tile h-full p-7 sm:p-8 ${isFeatured ? 'plus-ring' : ''}`}>
      <p className="text-sm font-semibold text-muted">{FOR[plan.id]?.()}</p>
      <h3 id={id} className="mt-2 font-display text-2xl font-bold text-text">
        {m.plus_plan_size({ size })}
      </h3>
      <p className="mt-6 font-display text-5xl font-extrabold tracking-tight text-text">{price}</p>
      <p className="mt-2 text-muted">{m.plus_plan_yearly({ monthly })}</p>
      {plan.isAvailable ? (
        <BuyButton plan={plan.id} describedBy={id} isFeatured={isFeatured} />
      ) : (
        <Unavailable describedBy={id} />
      )}
      <Included {...included} />
    </article>
  );
}
