import { planFiguresHere } from '#site/lib/plan-figures-here';
import { cheapestPlan, type PriceList } from '#site/lib/plus-plans';
import type { Fetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

/** What the licence costs at least, as soon as the prices are here. Its line keeps its height until
 *  then. */
export function PlusPriceLine({ prices }: Readonly<{ prices: Fetched<PriceList> }>) {
  const plan = prices.kind === 'ready' ? cheapestPlan(prices.value.plans) : undefined;
  return (
    <p className="mt-5 min-h-7 text-balance text-lg font-semibold">
      {plan ? m.plus_price_line({ price: planFiguresHere(plan).price }) : null}
    </p>
  );
}
