import { vi } from 'vitest';
import { DAY, NOW, type Service } from '../test-support';

export const PRICES = { 'plus-home': 'price_ten', 'plus-family': 'price_many' };
export const MONTHLY = 'price_ten_a_month';
export const PAST = 'price_many_before';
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
  latest_invoice: { billing_reason: string };
  cancellation_details: { reason: string | null } | null;
  metadata: Record<string, string>;
  items: {
    data: { price: { id: string }; current_period_start: number; current_period_end: number }[];
  };
}

/** What was asked of the fake: the method, the address, the form, and the name of a call that
 *  is done once. */
export interface Asked {
  method: string;
  url: string;
  form: Record<string, string>;
  once?: string;
}

/** What an invoice of the fake says of its money. */
export interface FakeBill {
  created: number;
  amount_paid: number;
  ending_balance: number;
  lines: { data: { amount: number }[] };
}

/** A stand-in for Stripe's API that keeps its subscriptions in a map. */
export interface FakeStripe {
  asked: Asked[];
  subscriptions: Map<string, FakeSubscription>;
  /** Payments and the invoice each one paid. */
  invoices: Map<string, string>;
  /** What the invoice of a payment says, where it is not a whole year paid today. */
  bills: Map<string, Partial<FakeBill>>;
  /** Who bought: the id of each customer and the address they paid with. */
  customers: Map<string, string>;
  /** The languages each customer reads, where Stripe knows them. */
  languages: Map<string, string[]>;
  /** Purchases, by the name Stripe gives each one. */
  sessions: Map<string, Record<string, unknown>>;
}

/** An active yearly subscription bought from `server`, or with none. */
export function subscription(
  server: string | null,
  changed: Partial<FakeSubscription> = {},
): FakeSubscription {
  return {
    id: 'sub_1',
    customer: 'cus_1',
    status: 'active',
    cancel_at: null,
    cancel_at_period_end: false,
    ended_at: null,
    latest_invoice: { billing_reason: 'subscription_create' },
    cancellation_details: null,
    metadata: { shop: 'kroma-plus', ...(server && { server }) },
    items: { data: [period(PRICES['plus-home'])] },
    ...changed,
  };
}

/** What every invoice of the fake was paid. */
export const INVOICED = 2900;

/** The year a subscription is in, at `price`. */
export function period(price: string, start = NOW) {
  return { price: { id: price }, current_period_start: start, current_period_end: start + YEAR };
}

function invoicePayments({ invoices }: FakeStripe, asked: URLSearchParams) {
  const wanted = asked.get('payment[payment_intent]') ?? asked.get('invoice')?.slice(3);
  return [...invoices.keys()]
    .filter((payment) => payment === wanted)
    .map((payment) => ({ invoice: `in_${payment}`, payment: { payment_intent: payment } }));
}

const YEAR_BILLED: FakeBill = {
  created: NOW,
  amount_paid: INVOICED,
  ending_balance: 0,
  lines: { data: [{ amount: INVOICED }] },
};

const billOf = ({ bills }: FakeStripe, payment: string) => ({
  id: `in_${payment}`,
  ...YEAR_BILLED,
  ...bills.get(payment),
});

const invoicesOf = (fake: FakeStripe, payer: string | null) =>
  [...fake.invoices]
    .filter(([, subscribed]) => subscribed === payer)
    .map(([payment]) => billOf(fake, payment))
    .sort((one, other) => other.created - one.created);

function customersFound({ customers }: FakeStripe, asked: URLSearchParams) {
  const wanted = asked.get('query')?.slice('email:"'.length, -1).toLowerCase() ?? '';
  return [...customers]
    .filter(([, email]) => email.toLowerCase().includes(wanted))
    .map(([id, email]) => ({ id, email }));
}

function refunded(fake: FakeStripe, { payment_intent: payment = '', amount }: Asked['form']) {
  const { amount_paid: whole } = billOf(fake, payment);
  return { amount: Number(amount ?? whole), currency: 'eur' };
}

function answerOf(fake: FakeStripe, { method, url, form }: Asked): unknown {
  const { pathname, searchParams } = new URL(url);
  const id = pathname.split('/').at(-1) ?? '';
  const held = fake.subscriptions.get(id);
  if (method === 'DELETE' && held) {
    held.status = 'canceled';
    held.ended_at = Math.floor(Date.now() / 1000);
  }
  const paidFor = fake.invoices.get(id.slice(3));
  const answers: Record<string, unknown> = {
    '/v1/checkout/sessions': { url: 'https://checkout.stripe.com/c/1' },
    '/v1/billing_portal/configurations/bpc_1': { id: 'bpc_1' },
    '/v1/billing_portal/sessions': { url: 'https://billing.stripe.com/p/1' },
    '/v1/invoice_payments': { data: invoicePayments(fake, searchParams) },
    '/v1/invoices': { data: invoicesOf(fake, searchParams.get('subscription')) },
    [`/v1/customers/${id}`]: {
      email: fake.customers.get(id),
      preferred_locales: fake.languages.get(id),
    },
    '/v1/customers/search': { data: customersFound(fake, searchParams) },
    '/v1/refunds': refunded(fake, form),
    [`/v1/checkout/sessions/${id}`]: fake.sessions.get(id),
    [`/v1/subscriptions/${id}`]: held,
    [`/v1/invoices/${id}`]: {
      parent: paidFor ? { subscription_details: { subscription: paidFor } } : null,
    },
  };
  return answers[pathname];
}

/** What `request` asks of Stripe. */
export async function askedOf(request: Request): Promise<Asked> {
  const form = Object.fromEntries(new URLSearchParams(await request.text()));
  const once = request.headers.get('idempotency-key');
  return { method: request.method, url: request.url, form, ...(once && { once }) };
}

const currencies = ['usd', 'eur'];
const OFFERS = {
  'plus-home': {
    product: 'prod_1',
    year: { price: PRICES['plus-home'], amount: 2900 },
    month: { price: MONTHLY, amount: 300 },
    currencies,
  },
  'plus-family': {
    product: 'prod_2',
    year: { price: PRICES['plus-family'], amount: 5900 },
    past: [PAST],
    currencies,
  },
};

/** Puts a fake Stripe behind `fetch`, and `plus` in the business of selling. */
export function selling(plus: Service): FakeStripe {
  const fake: FakeStripe = {
    asked: [],
    subscriptions: new Map(),
    invoices: new Map(),
    bills: new Map(),
    customers: new Map(),
    languages: new Map(),
    sessions: new Map(),
  };
  vi.stubGlobal('fetch', async (request: Request) => {
    const asked = await askedOf(request);
    fake.asked.push(asked);
    const answer = answerOf(fake, asked);
    return Response.json(answer ?? { error: {} }, { status: answer ? 200 : 404 });
  });
  Object.assign(plus.env, {
    STRIPE_KEY: 'rk_live_1',
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    OFFERS,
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
