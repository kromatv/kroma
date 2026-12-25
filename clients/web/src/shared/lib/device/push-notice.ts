import * as z from 'zod/mini';
import { deviceLanguageTags, matchLocale } from '@kromatv/i18n/locales';
import { openKept } from '@kromatv/seal';

// Every field degrades on its own rather than failing the whole payload: a
// push that shows nothing breaches the "must be user-visible" rule that gets
// a site's push permission revoked. `catch` is what buys that: absent, wrong
// type and empty all land on `undefined`, and the caller's fallback takes over.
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

// Three fields lib.dom omits because they are only specified for persistent
// (service-worker) notifications, which is exactly what these are: `image` is
// the big-picture poster, `renotify` re-alerts when a `tag` replaces an
// existing notification instead of swapping it silently, and `actions` is the
// buttons. Engines that lack them ignore them.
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
    // Browsers may strip the body under storage pressure, and a sealed one may
    // name a key this browser no longer has; still show something.
    return EMPTY;
  }
}

function inReadersLanguage(texts: Readonly<Record<string, string>>): string | undefined {
  const locales = Object.keys(texts);
  const asked = deviceLanguageTags().flatMap((tag) => matchLocale(locales, tag) ?? []);
  return texts[asked[0] ?? 'en'];
}

/** The banner for what a push event carried, opened with one of `keys` when it
 *  is sealed. One that cannot be read says who it is from and, in the reader's
 *  language, what `unopened` holds by locale. */
export async function noticeOf(
  push: { json: () => unknown } | null,
  keys: Keys,
  unopened: Readonly<Record<string, string>>,
): Promise<PushNotice> {
  const data = await payloadOf(push, keys);
  // Collapse a repeat, and a retried delivery, instead of stacking them.
  const tag = data.groupKey ?? data.id;
  const missing = data.title === undefined ? inReadersLanguage(unopened) : undefined;
  return {
    title: data.title ?? 'KROMA',
    options: {
      body: data.body ?? missing ?? '',
      icon: '/apple-touch-icon.png',
      badge: '/favicon-32.png',
      image: data.imageUrl,
      tag,
      renotify: Boolean(tag),
      data: { id: data.id, link: data.link, actions: data.actions },
      // Chrome shows at most two; the server orders them most-useful-first.
      actions: data.actions.slice(0, 2).map((a) => ({ action: a.id, title: a.label })),
    },
  };
}
