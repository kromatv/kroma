import { z } from 'zod';
import { listOf, type Stripe } from '../billing/stripe';

const Buyer = z.object({ id: z.string(), email: z.string() });
/** Somebody who bought something, as Stripe knows them. */
export type Buyer = z.infer<typeof Buyer>;

const escaped = (text: string) => text.replaceAll(/[\\"]/g, String.raw`\$&`);

/** Everyone in the Stripe account whose address is `email`, whatever its case. Stripe's search
 *  also finds the addresses that only contain this one, so each is compared again. */
export async function buyersOf(stripe: Stripe, email: string): Promise<Buyer[]> {
  const { data } = await stripe({
    method: 'GET',
    path: '/customers/search',
    form: { query: `email:"${escaped(email)}"`, limit: '100' },
    schema: listOf(Buyer),
  });
  const wanted = email.toLowerCase();
  return data.filter((buyer) => buyer.email.toLowerCase() === wanted);
}
