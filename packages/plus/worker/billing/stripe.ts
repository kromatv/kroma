import { z } from 'zod';

const API = 'https://api.stripe.com/v1';
/** The version of Stripe's API this Worker reads, in calls and in announcements. */
export const VERSION = '2026-09-30.endive';
const TIMEOUT_MS = 15_000;

/** One call to Stripe: what is asked, the form it is asked with, the part of the answer read. */
export interface Call<T> {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  form?: Record<string, string>;
  /** Names the call, so that asking twice does it once. */
  once?: string;
  schema: z.ZodType<T>;
}

/** What Stripe answers a call it does not grant. */
export class StripeRefusal extends Error {
  constructor(
    readonly status: number,
    { method, path }: Pick<Call<unknown>, 'method' | 'path'>,
  ) {
    super(`stripe answered ${status} to ${method} ${path}`);
  }
}

/** What Stripe wraps a list of `item` in. */
export const listOf = <T extends z.ZodType>(item: T) => z.object({ data: z.array(item) });

export type Stripe = <T>(call: Call<T>) => Promise<T>;

function requestFor(key: string, { method, path, form, once }: Call<unknown>): Request {
  const headers = {
    authorization: `Bearer ${key}`,
    'stripe-version': VERSION,
    ...(once && { 'idempotency-key': once }),
  };
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const url = new URL(`${API}${path}`);
  const asked = new URLSearchParams(form);
  if (method === 'POST') {
    return new Request(url, { method, headers, body: asked, signal });
  }
  url.search = asked.toString();
  return new Request(url, { method, headers, signal });
}

/** A client of Stripe's API under `key`. A refusal throws with its status and never with its
 *  message, which can name the buyer. */
export function stripeWith(key: string): Stripe {
  return async (call) => {
    const response = await fetch(requestFor(key, call));
    if (!response.ok) {
      await response.body?.cancel();
      throw new StripeRefusal(response.status, call);
    }
    return call.schema.parse(await response.json());
  };
}
