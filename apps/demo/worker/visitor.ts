/** Who is asking: the copy of the server their browser was given, or the shared one that
 * can only be watched. */
export type Visitor = { copy: string } | 'watcher';

const NAME = '__Host-kroma-demo';
const WATCHER = 'watch';

const encoder = new TextEncoder();

async function keyOf(secret: string): Promise<CryptoKey> {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  return crypto.subtle.importKey('raw', encoder.encode(secret), algorithm, false, [
    'sign',
    'verify',
  ]);
}

const toHex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const fromHex = (hex: string) =>
  Uint8Array.from({ length: hex.length / 2 }, (_, i) =>
    Number.parseInt(hex.slice(2 * i, 2 * i + 2), 16),
  );

/** The `Set-Cookie` that takes a browser's place back. */
export const NO_COOKIE = `${NAME}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;

function networkOf(address: string): string {
  const head = address.replace(/::.*/, '');
  return [...head.split(':'), '0', '0', '0'].slice(0, 4).join(':');
}

/** A name for whoever comes from `address`, which does not tell it. A home has one IPv6 network
 * and as many addresses as it likes, so only the network counts. */
export async function nameOfAddress(address: string, secret: string): Promise<string> {
  const network = address.includes(':') ? networkOf(address) : address;
  const mark = await crypto.subtle.sign('HMAC', await keyOf(secret), encoder.encode(network));
  return toHex(mark).slice(0, 16);
}

/** A name for a copy that nobody can guess. */
export function newCopyName(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
}

/** The `Set-Cookie` that gives a browser its place in the demo. */
export async function cookieOf(visitor: Visitor, secret: string): Promise<string> {
  const value = visitor === 'watcher' ? WATCHER : visitor.copy;
  const mark = toHex(await crypto.subtle.sign('HMAC', await keyOf(secret), encoder.encode(value)));
  return `${NAME}=${value}.${mark}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400`;
}

/** The visitor a request comes from, or null for one the demo gave no place. */
export async function visitorOf(request: Request, secret: string): Promise<Visitor | null> {
  const cookies = request.headers.get('cookie') ?? '';
  const [, value, mark] =
    new RegExp(String.raw`(?:^|; )${NAME}=(\w+)\.([0-9a-f]{64})`).exec(cookies) ?? [];
  if (!value || !mark) {
    return null;
  }
  const isOurs = await crypto.subtle.verify(
    'HMAC',
    await keyOf(secret),
    fromHex(mark),
    encoder.encode(value),
  );
  if (!isOurs) {
    return null;
  }
  return value === WATCHER ? 'watcher' : { copy: value };
}
