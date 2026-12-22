import { vi } from 'vitest';
import { DAY, NOW, type Service } from '../test-support';

export const PRICES = { 'plus-10': 'price_ten', 'plus-25': 'price_many' };
export const WEBHOOK_SECRET = 'whsec_test';
export const YEAR = 365 * DAY;

/** A subscription as Stripe describes it. */
export interface FakeSubscription {
  id: string;
  customer: string;
  status: string;
  cancel_at: number | null;
  cancel_at_period_end: boolean;
  ended_at: number | null;
  cancellation_details: { reason: string | null } | null;
  metadata: Record<string, string>;
  items: {
    data: { price: { id: string }; current_period_start: number; current_period_end: number }[];
  };
}

/** What was asked of the fake: the method, the address and the form. */
export interface Asked {
  method: string;
  url: string;
  form: Record<string, string>;
}

/** A stand-in for Stripe's API that keeps its subscriptions in a map. */
export interface FakeStripe {
  asked: Asked[];
  subscriptions: Map<string, FakeSubscription>;
  /** Payments and the invoice each one paid. */
  invoices: Map<string, string>;
}

/** An active yearly subscription bought from `server`. */
export function subscription(
  server: string,
  changed: Partial<FakeSubscription> = {},
): FakeSubscription {
  return {
    id: 'sub_1',
    customer: 'cus_1',
    status: 'active',
    cancel_at: null,
    cancel_at_period_end: false,
    ended_at: null,
    cancellation_details: null,
    metadata: { server },
    items: { data: [period(PRICES['plus-10'])] },
    ...changed,
  };
}

/** The year a subscription is in, at `price`. */
export function period(price: string, start = NOW) {
  return { price: { id: price }, current_period_start: start, current_period_end: start + YEAR };
}

function answerOf(fake: FakeStripe, { method, url }: Asked): unknown {
  const { pathname, searchParams } = new URL(url);
  const id = pathname.split('/').at(-1) ?? '';
  const held = fake.subscriptions.get(id);
  if (method === 'DELETE' && held) {
    held.status = 'canceled';
    held.ended_at = Math.floor(Date.now() / 1000);
  }
  const answers: Record<string, unknown> = {
    '/v1/checkout/sessions': { url: 'https://checkout.stripe.com/c/1' },
    '/v1/billing_portal/sessions': { url: 'https://billing.stripe.com/p/1' },
    '/v1/invoice_payments': {
      data: [...fake.invoices.keys()]
        .filter((payment) => payment === searchParams.get('payment[payment_intent]'))
        .map((payment) => ({ invoice: `in_${payment}` })),
    },
    [`/v1/subscriptions/${id}`]: held,
    [`/v1/invoices/${id}`]: {
      parent: { subscription_details: { subscription: fake.invoices.get(id.slice(3)) } },
    },
  };
  return answers[pathname];
}

/** Puts a fake Stripe behind `fetch`, and `plus` in the business of selling. */
export function selling(plus: Service): FakeStripe {
  const fake: FakeStripe = { asked: [], subscriptions: new Map(), invoices: new Map() };
  vi.stubGlobal('fetch', async (request: Request) => {
    const form = Object.fromEntries(new URLSearchParams(await request.text()));
    const asked = { method: request.method, url: request.url, form };
    fake.asked.push(asked);
    const answer = answerOf(fake, asked);
    return Response.json(answer ?? { error: {} }, { status: answer ? 200 : 404 });
  });
  Object.assign(plus.env, {
    STRIPE_KEY: 'sk_test_1',
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    OFFERS: {
      'plus-10': { price: PRICES['plus-10'], amount: 2900, currency: 'eur' },
      'plus-25': { price: PRICES['plus-25'], amount: 5900, currency: 'eur' },
    },
  });
  return fake;
}

/** The hex HMAC Stripe signs `body` with at `at`. */
export async function markOf(body: string, at = NOW, secret = WEBHOOK_SECRET): Promise<string> {
  const utf8 = new TextEncoder();
  const hmac = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', utf8.encode(secret), hmac, false, ['sign']);
  const mark = await crypto.subtle.sign('HMAC', key, utf8.encode(`${at}.${body}`));
  return Array.from(new Uint8Array(mark), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The header Stripe sends with an event, with the fields a reader must ignore. */
export async function headerOf(body: string, at = NOW): Promise<string> {
  return `t=${at},v0=00,v1=${await markOf(body, at)},destination=we_1`;
}
