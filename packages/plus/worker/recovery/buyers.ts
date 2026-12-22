import { z } from 'zod';
import { listOf, type Stripe } from '../billing/stripe';

const Customers = listOf(z.object({ id: z.string(), email: z.string().nullable() }));

/** Somebody who bought something, as Stripe knows them. */
export interface Buyer {
  id: string;
  email: string;
}

const escaped = (text: string) => text.replaceAll(/[\\"]/g, String.raw`\$&`);

/** Everyone in the Stripe account whose address is `email`, whatever its case. Stripe's search
 *  also finds the addresses that only contain this one, so each is compared again. */
export async function buyersOf(stripe: Stripe, email: string): Promise<Buyer[]> {
  const { data } = await stripe({
    method: 'GET',
    path: '/customers/search',
    form: { query: `email:"${escaped(email)}"`, limit: '100' },
    schema: Customers,
  });
  const wanted = email.toLowerCase();
  return data.flatMap(({ id, email: held }) =>
    held?.toLowerCase() === wanted ? [{ id, email: held }] : [],
  );
}
