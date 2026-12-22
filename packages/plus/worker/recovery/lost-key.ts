import type { Stripe } from '../billing/stripe';
import { lostKeyLetter } from '../mail/letter';
import type { Postman } from '../mail/postman';
import type { Lang } from '../mail/words';
import { PLANS } from '../plans';
import { buyersOf } from './buyers';
import type { Bought, Links } from './links';

/** What answering somebody who lost their key takes. */
export interface LostKeys {
  stripe: Stripe;
  links: Links;
  post: Postman;
  site: string;
  now: number;
}

/** Whoever says they lost a key: the address they paid with, and the language they read. */
export interface Loser {
  email: string;
  lang: Lang;
}

async function wayTo({ links, site, now }: LostKeys, { id, plan }: Bought) {
  const token = await links.make(id, now);
  return token
    ? [{ href: `${site}/recover#${token}`, monthlyBytes: PLANS[plan].monthlyBytes }]
    : [];
}

/** Sends one letter with a link for each licence bought with `email` that still runs. It goes to
 *  the address Stripe has, and an address nobody paid with gets nothing. */
export async function sendLinks(desk: LostKeys, { email, lang }: Loser): Promise<void> {
  const buyers = await buyersOf(desk.stripe, email);
  const [buyer] = buyers;
  if (!buyer) {
    return;
  }
  const customers = buyers.map(({ id }) => id);
  const licences = await desk.links.boughtBy(customers, desk.now);
  const ways = (await Promise.all(licences.map((licence) => wayTo(desk, licence)))).flat();
  if (ways.length > 0) {
    await desk.post(buyer.email, lostKeyLetter(lang, ways));
  }
}
