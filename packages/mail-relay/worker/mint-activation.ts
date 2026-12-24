import { activationUrl, PENDING_TTL_SECS, sealPending } from './activation';
import type { Env } from './env';
import { budgetKey, takeDaily } from './limits';
import { type Refusal, refusal } from './refusal';
import { ActivatePayload, type SignedRequest } from './schemas';
import { ASK_PER_ADDRESS_DAY } from './send-budget';
import { openCall, type SignedCall } from './signed-call';

const ACTIVATE_PER_ORIGIN_DAY = 5;

async function refuseAsking(
  env: Env,
  { payload, originKey, now }: SignedCall<ActivatePayload>,
): Promise<Refusal | null> {
  const mailbox = await budgetKey(env.LIMIT_SECRET, payload.to);
  const address = { key: `ask:${mailbox}`, limit: ASK_PER_ADDRESS_DAY };
  if (!(await takeDaily(env.COUNTERS, address, now))) {
    return refusal(429, 'this address was asked recently');
  }
  const origin = { key: `ask:${originKey}`, limit: ACTIVATE_PER_ORIGIN_DAY };
  return (await takeDaily(env.COUNTERS, origin, now))
    ? null
    : refusal(429, 'this origin asked enough for today');
}

/**
 * Mints the link its owner's mailbox may click, or says why not. Minting is what
 * the budgets are spent on, so a flood of questions is stopped before any message
 * exists. `address`, the caller's, rides in the link, so the page that asks can
 * show which machine is behind the origin.
 */
export async function mintActivation(
  env: Env,
  request: SignedRequest,
  address: string,
): Promise<{ url: string; expiresAt: number } | Refusal> {
  const call = await openCall(env, request, ActivatePayload);
  if ('status' in call) {
    return call;
  }
  const refused = await refuseAsking(env, call);
  if (refused) {
    return refused;
  }
  const expiresAt = call.now + PENDING_TTL_SECS;
  const { to, token } = call.payload;
  const pending = { a: to, o: call.origin, t: token, i: address, e: expiresAt };
  const blob = await sealPending(env.GRANT_SECRET, pending);
  return { url: activationUrl(env.PUBLIC_URL, blob), expiresAt: expiresAt * 1000 };
}
