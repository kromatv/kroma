import { planFiguresHere } from '#site/lib/plan-figures-here';
import { cheapestPlan, type PlusPlan, type PriceList } from '#site/lib/plus-plans';
import type { Fetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

function lineFor(plan: PlusPlan): string {
  const { price } = planFiguresHere(plan, 'year');
  return plan.monthly
    ? m.plus_price_line_monthly({ monthly: planFiguresHere(plan, 'month').price, yearly: price })
    : m.plus_price_line({ price });
}

/** What the licence costs at least, as soon as the prices are here. Its line keeps its height until
 *  then. */
export function PlusPriceLine({ prices }: Readonly<{ prices: Fetched<PriceList> }>) {
  const plan = prices.kind === 'ready' ? cheapestPlan(prices.value.plans) : undefined;
  return (
    <p className="mt-5 min-h-7 text-balance text-lg font-semibold">{plan ? lineFor(plan) : null}</p>
  );
}
