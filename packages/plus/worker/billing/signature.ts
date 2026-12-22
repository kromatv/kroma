const TOLERANCE_SECS = 5 * 60;
const HMAC = { name: 'HMAC', hash: 'SHA-256' };

const utf8 = new TextEncoder();

/** A delivery as it arrived: its exact text and its `Stripe-Signature` header. */
export interface Delivery {
  body: string;
  header: string;
}

function bytesOf(hex: string): Uint8Array<ArrayBuffer> | null {
  const pairs = /^(?:[0-9a-f]{2})+$/.test(hex) ? hex.match(/../g) : null;
  return pairs && Uint8Array.from(pairs, (pair) => Number.parseInt(pair, 16));
}

function valuesOf(header: string, name: string): string[] {
  return header
    .split(',')
    .filter((entry) => entry.startsWith(`${name}=`))
    .map((entry) => entry.slice(name.length + 1));
}

/** Whether Stripe signed this delivery with `secret`, within five minutes of `now`. While a
 *  secret is being replaced Stripe signs with both, and one that holds is enough. */
export async function isFromStripe(
  { body, header }: Delivery,
  secret: string,
  now: number,
): Promise<boolean> {
  const [at = ''] = valuesOf(header, 't');
  if (!/^\d+$/.test(at) || Math.abs(now - Number(at)) > TOLERANCE_SECS) {
    return false;
  }
  const key = await crypto.subtle.importKey('raw', utf8.encode(secret), HMAC, false, ['verify']);
  const signed = utf8.encode(`${at}.${body}`);
  const marks = valuesOf(header, 'v1')
    .map(bytesOf)
    .filter((mark) => mark !== null);
  const held = await Promise.all(
    marks.map((mark) => crypto.subtle.verify(HMAC.name, key, mark, signed)),
  );
  return held.includes(true);
}
