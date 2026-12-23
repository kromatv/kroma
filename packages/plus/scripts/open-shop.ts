import { parseArgs } from 'node:util';
import { z } from 'zod';
import { openShop } from '../worker/billing/shop';
import { stripeWith } from '../worker/billing/stripe';

const { values } = parseArgs({
  options: {
    home: { type: 'string', default: '29,3' },
    family: { type: 'string', default: '59,6' },
    circle: { type: 'string', default: '99,10' },
    currencies: { type: 'string', default: 'usd,eur,chf' },
    service: { type: 'string', default: 'https://plus.kroma.tv' },
    site: { type: 'string', default: 'https://kroma.tv/plus' },
  },
});

const Whole = z.coerce.number().int().positive();
const Currencies = z.tuple([z.string().length(3)], z.string().length(3));
const Costs = z.tuple([Whole], Whole);

function cents(costs: string) {
  const [year, month] = Costs.parse(costs.split(',')).map((amount) => amount * 100);
  return { year: Whole.parse(year), ...(month && { month }) };
}

const { offers, portal, orders, secret } = await openShop(
  stripeWith(z.string().nonempty().parse(process.env.STRIPE_KEY)),
  {
    prices: new Map([
      ['plus-home', cents(values.home)],
      ['plus-family', cents(values.family)],
      ['plus-circle', cents(values.circle)],
    ]),
    currencies: Currencies.parse(values.currencies.split(',')),
    service: values.service,
    site: values.site,
  },
);

const settings = { OFFERS: Object.fromEntries(offers), PORTAL: portal, ORDERS_URL: orders };
console.error(JSON.stringify(settings, null, 2));
if (secret) {
  console.log(secret);
}
