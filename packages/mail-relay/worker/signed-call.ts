import { firstIssue } from '@kromatv/relay-grant';
import type { z } from 'zod';
import { type Env, nowSecs } from './env';
import { openSigned } from './identity';
import { banned, budgetKey } from './limits';
import { type Refusal, refusal } from './refusal';
import { PAYLOAD_WINDOW_SECS, type SignedRequest } from './schemas';

/** What an authenticated server asked, once its key vouched for it. */
export interface SignedCall<T> {
  origin: string;
  /** The key this origin's budgets and its ban are kept under. */
  originKey: string;
  payload: T;
  now: number;
}

/**
 * Opens a call every authenticated route starts with: the instance's key must
 * vouch for the payload, the origin must not be shut out, and the payload must
 * be what the route takes, stamped about now.
 */
export async function openCall<T extends { ts: number }>(
  env: Env,
  request: SignedRequest,
  schema: z.ZodType<T>,
): Promise<SignedCall<T> | Refusal> {
  const now = nowSecs();
  const signed = await openSigned(env.GRANT_SECRET, request, now);
  if (!signed) {
    return refusal(401, 'invalid instance or signature');
  }
  const origin = signed.instance.o;
  const originKey = await budgetKey(env.LIMIT_SECRET, origin);
  if (await banned(env.COUNTERS, originKey)) {
    return refusal(403, 'this origin is shut out');
  }
  const parsed = schema.safeParse(signed.payload);
  if (!parsed.success) {
    return refusal(400, firstIssue(parsed.error));
  }
  return Math.abs(now - parsed.data.ts) > PAYLOAD_WINDOW_SECS
    ? refusal(400, 'ts: not from about now')
    : { origin, originKey, payload: parsed.data, now };
}
