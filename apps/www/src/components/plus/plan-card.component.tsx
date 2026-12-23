import { intlLocale } from '@kromatv/i18n';
import { useId } from 'react';
import { buttonClass } from '#site/components/button.component';
import { BuyButton } from '#site/components/plus/buy-button.component';
import { getLocale } from '#site/lib/i18n';
import { planFiguresHere } from '#site/lib/plan-figures-here';
import type { Every, PlusPlan } from '#site/lib/plus-plans';
import { m } from '#site/paraglide/messages';

const FOR: Readonly<Record<string, (() => string) | undefined>> = {
  'plus-home': m.plus_plan_for_household,
  'plus-family': m.plus_plan_for_family,
  'plus-circle': m.plus_plan_for_circle,
};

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

function Use({ share }: Readonly<{ share: number }>) {
  const isShort = share > 1;
  const written = new Intl.NumberFormat(intlLocale(getLocale()), { style: 'percent' });
  return (
    <div className="mt-7">
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full origin-left rounded-full transition-transform duration-300 ease-out rtl:origin-right ${isShort ? 'bg-white/30' : 'bg-white'}`}
          style={{ transform: `scaleX(${isShort ? 1 : share})` }}
        />
      </div>
      <p className="mt-3 text-sm font-medium text-muted">
        {isShort ? m.plus_plan_short() : m.plus_plan_use({ share: written.format(share) })}
      </p>
    </div>
  );
}

type Held = Omit<ReturnType<typeof planFiguresHere>, 'price' | 'spread' | 'every'>;

function Holds({ size, films, films4k, speed, count }: Readonly<Held>) {
  return (
    <ul className="mt-7 flex flex-col gap-2.5 border-t border-white/10 pt-6 text-[0.95rem] leading-snug text-muted">
      <li className="text-lg font-semibold text-text">{m.plus_plan_size({ size })}</li>
      <li>{m.plus_plan_films({ films, films4k })}</li>
      <li>{m.plus_plan_speed({ speed, count })}</li>
    </ul>
  );
}

type Paid = Pick<ReturnType<typeof planFiguresHere>, 'price' | 'spread' | 'every'>;

function Price({ price, spread, every }: Readonly<Paid>) {
  return (
    <>
      <p className="mt-6 font-display text-5xl font-extrabold tracking-tight text-text">{price}</p>
      <p className="mt-2 text-muted">
        {every === 'month'
          ? m.plus_plan_monthly({ yearly: spread })
          : m.plus_plan_yearly({ monthly: spread })}
      </p>
    </>
  );
}

export interface PlanCardProps {
  plan: PlusPlan;
  /** How often the visitor would pay. */
  every: Every;
  /** What the visitor would use in a month, in bytes. */
  use: number;
  /** Whether it is the smallest plan that holds that. */
  isEnough: boolean;
}

/** One plan with its price and how much of it the visitor would use. */
export function PlanCard({ plan, every, use, isEnough }: Readonly<PlanCardProps>) {
  const id = useId();
  const { price, spread, every: paid, ...held } = planFiguresHere(plan, every);
  const { [plan.id]: name = () => held.size } = FOR;
  return (
    <article className={`plus-tile h-full p-7 sm:p-8 ${isEnough ? 'plus-ring' : ''}`}>
      <div className="flex min-h-8 items-start justify-between gap-3">
        <h3 id={id} className="font-display text-xl font-bold leading-tight text-text">
          {name()}
        </h3>
        {isEnough ? (
          <p className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-black">
            {m.plus_plan_enough()}
          </p>
        ) : null}
      </div>
      <Price price={price} spread={spread} every={paid} />
      <Use share={use / plan.monthlyBytes} />
      {plan.isAvailable ? (
        <BuyButton plan={plan.id} every={paid} describedBy={id} isFeatured={isEnough} />
      ) : (
        <Unavailable describedBy={id} />
      )}
      <Holds {...held} />
    </article>
  );
}
