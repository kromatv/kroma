import { z } from 'zod';
import type { KromaClient } from '../../kroma-client';
import type { SubscribeBody } from './schemas';

/** Why push cannot work on this device, or `null` when it can. One vocabulary
 * across every client, so the settings screen gives the same explanation on the
 * web app and the phone. */
export const PushBlocker = z.enum([
  'unsupported',
  'insecure',
  'needs-install',
  'needs-rebuild',
  'simulator',
  'denied',
]);
export type PushBlocker = z.infer<typeof PushBlocker>;

/** What {@link PushCapability.subscribe} is given by the shared layer. */
export interface PushSubscribeContext {
  applicationServerKey: string;
}

/** Which registration a key was agreed for. */
export interface PushRegistration {
  server: string;
  endpoint: string;
}

/** This device's half of one key agreement. */
export interface PushSealOffer {
  sealOffer: string;
  /** Keeps the key `sealAnswer` leads to where the code that opens a push
   * finds it. */
  accept(sealAnswer: string, registration: PushRegistration): Promise<void>;
}

/** How a device gets pushes that nobody between the server and itself can
 * read. `@kromatv/seal`'s `createSealing` is the implementation. */
export interface PushSealing {
  offer(): Promise<PushSealOffer>;
  /** Whether a key for this registration is kept already. */
  covers(registration: PushRegistration): Promise<boolean>;
}

/** The per-platform half: reaching this device's push system. Implementations
 * do no orchestration and talk to no API; throwing a {@link PushBlocker} as the
 * error message from `subscribe` is how a platform reports a refusal it could
 * only discover by trying. */
export interface PushCapability {
  blocker(): Promise<PushBlocker | null>;
  subscribe(context: PushSubscribeContext): Promise<SubscribeBody>;
  endpoint(): Promise<string | null>;
  unsubscribe(): Promise<void>;
  /** Absent where nothing can open a sealed push. */
  sealing?: PushSealing;
}

/** Turn push on for this device. Throws with a {@link PushBlocker} as the
 * message, so a caller can look the reason up in its own translations. */
export async function enablePush(capability: PushCapability, client: KromaClient): Promise<void> {
  // Check before prompting: iOS grants one permission dialog per install, so
  // prompting on a device that cannot receive push burns it for good.
  const blocker = await capability.blocker();
  if (blocker) {
    throw new Error(blocker);
  }

  const { publicKey } = await client.notifications.push.key();
  const subscription = await capability.subscribe({ applicationServerKey: publicKey });
  await registerPush(subscription, { client, sealing: capability.sealing });
}

/** Tell the server about this device, sealing its pushes when both can. A device
 * that cannot make a key, or keep the one agreed on, is registered without. */
export async function registerPush(
  subscription: SubscribeBody,
  { client, sealing }: { client: KromaClient; sealing: PushSealing | undefined },
): Promise<void> {
  const { push } = client.notifications;
  const half = await sealing?.offer().catch(() => undefined);
  const { sealAnswer } = await push.subscribe({ ...subscription, sealOffer: half?.sealOffer });
  if (half && sealAnswer) {
    await keepOrUnseal(half.accept(sealAnswer, registrationOf(client, subscription)), {
      client,
      endpoint: subscription.endpoint,
    });
  }
}

/** Seal the pushes of a device that registered before it or its server could.
 * Does nothing for one that already has a key, and leaves the registration as it
 * is when the server refuses. */
export async function sealPush(capability: PushCapability, client: KromaClient): Promise<void> {
  const { sealing } = capability;
  const endpoint = await capability.endpoint();
  if (!sealing || !endpoint) {
    return;
  }
  const registration = registrationOf(client, { endpoint });
  if (await sealing.covers(registration)) {
    return;
  }
  const { push } = client.notifications;
  // Making a key is slow on a phone. A server that cannot seal, or does not know
  // this registration, refuses here first.
  await push.seal({ endpoint });
  const half = await sealing.offer();
  const { sealAnswer } = await push.seal({ endpoint, sealOffer: half.sealOffer });
  if (sealAnswer) {
    await keepOrUnseal(half.accept(sealAnswer, registration), { client, endpoint });
  }
}

const registrationOf = (client: KromaClient, { endpoint }: { endpoint: string }) => ({
  server: client.baseUrl,
  endpoint,
});

// The server seals with a key from the moment it answers, so one this device
// could not keep has to be given up, or every push would arrive unreadable.
async function keepOrUnseal(
  keeping: Promise<void>,
  { client, endpoint }: { client: KromaClient; endpoint: string },
): Promise<void> {
  try {
    await keeping;
  } catch {
    await client.notifications.push.seal({ endpoint });
  }
}

/** Turn push off for this device, both sides. The platform subscription goes
 * first: if the server call then fails, the device is already silent instead of
 * one the user believes is off but which still buzzes. */
export async function disablePush(capability: PushCapability, client: KromaClient): Promise<void> {
  const endpoint = await capability.endpoint();
  await capability.unsubscribe();
  if (endpoint) {
    await client.notifications.push.unsubscribe(endpoint);
  }
}
