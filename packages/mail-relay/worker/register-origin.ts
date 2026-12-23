import { provesOrigin } from './challenge';
import { type Env, nowSecs } from './env';
import { INSTANCE_TTL_SECS, importPublicKey, sealInstance } from './identity';
import { banned, budgetKey } from './limits';
import { type Refusal, refusal } from './refusal';
import type { RegisterRequest } from './schemas';

/**
 * Seals an origin and its key into the instance the server signs everything else
 * with, or says why not. The one unauthenticated call: a public origin must prove
 * it holds the key.
 */
export async function registerOrigin(
  env: Env,
  { origin, publicKey }: RegisterRequest,
): Promise<{ instance: string; expiresAt: number } | Refusal> {
  if (!(await importPublicKey(publicKey))) {
    return refusal(400, 'publicKey: not a P-256 point');
  }
  if (await banned(env.COUNTERS, await budgetKey(env.LIMIT_SECRET, origin))) {
    return refusal(403, 'this origin is shut out');
  }
  if (!(await provesOrigin(origin, publicKey))) {
    return refusal(403, 'the origin did not answer the challenge with this key');
  }
  const expiresAt = nowSecs() + INSTANCE_TTL_SECS;
  const instance = await sealInstance(env.GRANT_SECRET, { o: origin, k: publicKey, e: expiresAt });
  return { instance, expiresAt: expiresAt * 1000 };
}
