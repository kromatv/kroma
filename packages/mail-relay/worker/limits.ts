import { b64url } from '@kromatv/relay-grant';

/** The KV binding's shape, declared locally like the rate limiter's. */
export interface Counters {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

const DAY_SECS = 24 * 60 * 60;

const IPV6_GROUPS = 8;
const SUBSCRIBER_GROUPS = 4;

const utf8 = new TextEncoder();

/**
 * Take one unit from `key`'s budget for the current day, or say it is spent.
 * Best-effort: KV is eventually consistent, so a burst may overshoot by a few.
 * The per-minute rate limiters are what stop a burst; this is what stops a slow drip.
 */
export async function takeDaily(
  kv: Counters,
  key: string,
  limit: number,
  nowSecs: number,
): Promise<boolean> {
  const bucket = `${key}:${Math.floor(nowSecs / DAY_SECS)}`;
  const used = Number((await kv.get(bucket)) ?? '0');
  if (used >= limit) {
    return false;
  }
  await kv.put(bucket, String(used + 1), { expirationTtl: 2 * DAY_SECS });
  return true;
}

/**
 * A key for a mailbox or an origin that cannot be turned back into it: an
 * HMAC under a secret only the relay holds, so a dump of the store names nobody.
 */
export async function budgetKey(secret: string, subject: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    utf8.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, utf8.encode(subject.trim().toLowerCase()));
  return b64url(mac).slice(0, 22);
}

/** Whether the operator shut this origin out: `wrangler kv key put ban:<key> 1`. */
export async function banned(kv: Counters, originKey: string): Promise<boolean> {
  return (await kv.get(`ban:${originKey}`)) !== null;
}

const groupsOf = (part: string | undefined) => (part ? part.split(':') : []);

/**
 * The network a caller's address stands for: an IPv4 address is itself, an
 * IPv6 address is its /64, because one subscriber holds a whole /64 and can
 * call from any address in it.
 */
export function networkOf(address: string): string {
  if (!address.includes(':')) {
    return address;
  }
  const [head, tail] = address.toLowerCase().split('::');
  const leading = groupsOf(head);
  const trailing = groupsOf(tail);
  const gap = Math.max(0, IPV6_GROUPS - leading.length - trailing.length);
  const groups =
    tail === undefined
      ? leading
      : [...leading, ...Array.from({ length: gap }, () => '0'), ...trailing];
  const prefix = groups.slice(0, SUBSCRIBER_GROUPS).map((group) => group.replace(/^0+(?=.)/, ''));
  return `${prefix.join(':')}::/64`;
}
