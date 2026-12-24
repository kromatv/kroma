import { activationBlob, blockUrl, openPending, sealBlock } from './activation';
import { type Allowed, exactly, onOrigin, refuseContent } from './content';
import { deliver, type EmailSender, failure } from './deliver';
import { type Env, marksOf } from './env';
import { type Refusal, refusal } from './refusal';
import { SendPayload, type SignedRequest } from './schemas';
import { spentBudget } from './send-budget';
import { openCall, type SignedCall } from './signed-call';

interface Sending extends SignedCall<SendPayload> {
  caller: string;
  active: boolean;
}

// A message from a server nobody activated may only be the question itself,
// to the mailbox it was minted for: every link in it that one live link.
async function activationLinkFor(env: Env, sending: Sending): Promise<Allowed | null> {
  const { origin, now, payload } = sending;
  const link = /https?:\/\/[^\s"'<>()]+/.exec(`${payload.text}\n${payload.html}`)?.[0] ?? '';
  const blob = activationBlob(env.PUBLIC_URL, link);
  if (!blob) {
    return null;
  }
  const pending = await openPending(env.GRANT_SECRET, blob, now);
  return pending?.o === origin && pending.a === payload.to ? exactly(link) : null;
}

async function refuseSending(env: Env, sending: Sending): Promise<Refusal | null> {
  const { origin, originKey, payload, caller, active, now } = sending;
  const { to, text, html } = payload;
  const allowed = active ? onOrigin(origin) : await activationLinkFor(env, sending);
  if (!allowed) {
    return refusal(403, 'activation required');
  }
  if (active && (await marksOf(env).blocked(origin, to))) {
    return refusal(410, 'address opted out');
  }
  const spent = await spentBudget(env, { to, caller, originKey, active, now });
  if (spent) {
    return refusal(429, spent);
  }
  const reason = refuseContent(allowed, text, html);
  return reason ? refusal(422, reason) : null;
}

async function optOutLink(env: Env, { origin, payload, now }: Sending): Promise<string> {
  const blob = await sealBlock(env.GRANT_SECRET, { a: payload.to, o: origin }, now);
  return blockUrl(env.PUBLIC_URL, blob);
}

// One delivery, and what it means when it fails: a mailbox the mail service
// gave up on is closed to this origin from here on.
async function carry(env: Env, email: EmailSender, sending: Sending): Promise<Refusal | null> {
  const { origin, payload, active } = sending;
  const optOut = active ? await optOutLink(env, sending) : undefined;
  try {
    await deliver(email, env, { ...payload, origin, optOut });
  } catch (error) {
    const outcome = failure(error);
    if (outcome.status === 410) {
      await marksOf(env).block(origin, payload.to);
    }
    return outcome;
  }
  if (active) {
    await marksOf(env).refresh(origin);
  }
  return null;
}

/**
 * Carries the one message a server signed, to one mailbox, or says why not. An
 * active server's links may lead back to its origin, and the mailbox must not
 * have opted out; a server nobody activated may only send the question, and its
 * only link the relay's own.
 */
export async function sendMessage(
  env: Env,
  request: SignedRequest,
  caller: string,
): Promise<Refusal | null> {
  const call = await openCall(env, request, SendPayload);
  if ('status' in call) {
    return call;
  }
  if (!env.EMAIL) {
    return refusal(503, 'email is not configured on this relay');
  }
  const sending = { ...call, caller, active: await marksOf(env).active(call.origin) };
  return (await refuseSending(env, sending)) ?? carry(env, env.EMAIL, sending);
}
