import { parseArgs } from 'node:util';
import { z } from 'zod';
import { openShop } from '../worker/billing/shop';
import { stripeWith } from '../worker/billing/stripe';

const { values } = parseArgs({
  options: {
    ten: { type: 'string', default: '29' },
    'twenty-five': { type: 'string', default: '59' },
    fifty: { type: 'string', default: '99' },
    currencies: { type: 'string', default: 'usd,eur,chf' },
    service: { type: 'string', default: 'https://plus.kroma.tv' },
    site: { type: 'string', default: 'https://kroma.tv/plus' },
  },
});

const Whole = z.coerce.number().int().positive();
const Currencies = z.tuple([z.string().length(3)], z.string().length(3));
const cents = (amount: string) => Whole.parse(amount) * 100;

const { offers, portal, orders, secret } = await openShop(
  stripeWith(z.string().nonempty().parse(process.env.STRIPE_KEY)),
  {
    prices: new Map([
      ['plus-10', cents(values.ten)],
      ['plus-25', cents(values['twenty-five'])],
      ['plus-50', cents(values.fifty)],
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
