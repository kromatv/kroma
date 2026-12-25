import * as z from 'zod/mini';
import { openKept } from '@kromatv/seal';

// Every field degrades on its own: a push that shows nothing gets the site's permission revoked.
const text = z.catch(z.optional(z.string().check(z.minLength(1))), undefined);

const Action = z.object({
  id: z.catch(z.string(), ''),
  label: z.catch(z.string(), ''),
  kind: z.catch(z.optional(z.enum(['link', 'api'])), undefined),
  href: text,
  method: text,
});

const PushPayload = z.object({
  title: text,
  body: text,
  imageUrl: text,
  link: text,
  id: text,
  groupKey: text,
  actions: z.catch(z.array(Action), []),
});
type PushPayload = z.infer<typeof PushPayload>;

const Sealed = z.object({ sealed: z.string() });

const EMPTY = PushPayload.parse({});

/** What a banner keeps of its push, for the click that comes later. */
export const PushRow = z.pick(PushPayload, { id: true, link: true, actions: true });

// lib.dom omits these three, specified for a service worker's notifications only.
interface KromaNotificationOptions extends NotificationOptions {
  image?: string;
  renotify?: boolean;
  actions?: { action: string; title: string; icon?: string }[];
}

/** The banner a push asks for, as `showNotification` takes it. */
export interface PushNotice {
  title: string;
  options: KromaNotificationOptions;
}

type Keys = { read: () => Promise<string | null> };

async function unsealed(message: unknown, keys: Keys): Promise<unknown> {
  const { success, data } = Sealed.safeParse(message);
  if (!success) {
    return message;
  }
  return JSON.parse(String(await openKept(await keys.read(), data.sealed)));
}

async function payloadOf(push: { json: () => unknown } | null, keys: Keys): Promise<PushPayload> {
  try {
    return PushPayload.safeParse(await unsealed(push?.json(), keys)).data ?? EMPTY;
  } catch {
    // The browser may strip the body under storage pressure; still show something.
    return EMPTY;
  }
}

/** The banner for what a push event carried, opened with one of `keys` when it
 *  is sealed. One that cannot be read still says who it is from. */
export async function noticeOf(
  push: { json: () => unknown } | null,
  keys: Keys,
): Promise<PushNotice> {
  const data = await payloadOf(push, keys);
  const tag = data.groupKey ?? data.id;
  return {
    title: data.title ?? 'KROMA',
    options: {
      body: data.body ?? '',
      icon: '/apple-touch-icon.png',
      badge: '/favicon-32.png',
      image: data.imageUrl,
      tag,
      renotify: Boolean(tag),
      data: { id: data.id, link: data.link, actions: data.actions },
      // Chrome shows two at most.
      actions: data.actions.slice(0, 2).map((a) => ({ action: a.id, title: a.label })),
    },
  };
}
