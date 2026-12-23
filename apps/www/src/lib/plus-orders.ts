import { site } from '@kromatv/site-meta';
import { z } from 'zod';
import { fetchJson } from '#site/lib/fetch-json';
import { getLocale } from '#site/lib/i18n';
import type { Every } from '#site/lib/plus-plans';

const KEPT = 'kroma-plus-order';
const ACTIVATION = '/admin/remote';

const OrderId = z.string().regex(/^cs_(?:live|test)_[A-Za-z0-9]{20,200}$/);
const Page = z.object({ url: z.url({ protocol: /^https$/ }) });

const Order = z.discriminatedUnion('state', [
  z.object({ state: z.enum(['unpaid', 'used', 'ended']) }),
  z.object({ state: z.literal('ready'), key: z.string() }),
]);
/** What became of a purchase, as the licence service tells whoever made it. */
export type Order = z.infer<typeof Order>;

/** Answers the page where `plan` is paid, by the year or by the month. The language of this page is the one the
 *  buyer is written to in. */
export async function orderPage(plan: string, every: Every): Promise<string> {
  const body = { plan, every, lang: getLocale() };
  const { url } = await fetchJson(`${site.plusUrl}/v1/orders`, { schema: Page, body });
  return url;
}

/** Reads what became of the purchase `order`. */
export function fetchOrder(order: string, signal?: AbortSignal): Promise<Order> {
  return fetchJson(`${site.plusUrl}/v1/orders/state`, { schema: Order, body: { order }, signal });
}

/** The purchase this browser made, while its licence waits for a server. */
export function keptOrder(): string | null {
  return OrderId.safeParse(localStorage.getItem(KEPT)).data ?? null;
}

/** Forgets the purchase, once its licence is on a server or was given back. */
export function forgetOrder(): void {
  localStorage.removeItem(KEPT);
}

/** Takes the purchase the payment page sent this browser back with out of the address, and keeps
 *  it, so that closing the page loses nothing. Without one, answers the purchase kept before. */
export function takeOrder(): string | null {
  const address = new URL(globalThis.location.href);
  const order = OrderId.safeParse(address.searchParams.get('order')).data;
  if (!order) {
    return keptOrder();
  }
  localStorage.setItem(KEPT, order);
  address.searchParams.delete('order');
  globalThis.history.replaceState(globalThis.history.state, '', address);
  return order;
}

/** Where the server at `address` turns on the licence of `key`. The key goes after the `#`, which
 *  a browser sends to nobody. */
export function activationPage(address: string, key: string): string {
  const page = new URL(ACTIVATION, address);
  page.hash = new URLSearchParams({ plus: key }).toString();
  return page.href;
}
