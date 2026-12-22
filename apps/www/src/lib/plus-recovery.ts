import { site } from '@kromatv/site-meta';
import { z } from 'zod';
import { fetchJson } from '#site/lib/fetch-json';
import type { Lang } from '#site/lib/i18n';

const SERVICE = `${site.plusUrl}/v1/recovery`;

const Token = z.string().regex(/^[\w-]{43}$/);
const Heard = z.object({});
const Made = z.object({ key: z.string() });

/** Has a link that makes a new licence key sent to `email`, in the language of the page. The
 *  service answers the same whether or not a licence was bought with that address. */
export async function askForLink(email: string, lang: Lang): Promise<void> {
  await fetchJson(SERVICE, { schema: Heard, body: { email, lang } });
}

/** Spends the link that holds `token` on a new licence key. */
export async function makeKey(token: string): Promise<string> {
  const { key } = await fetchJson(`${SERVICE}/key`, { schema: Made, body: { token } });
  return key;
}

/** What the link this page was opened with holds, after the `#` no server is sent. */
export function linkToken(): string | null {
  return Token.safeParse(globalThis.location.hash.slice(1)).data ?? null;
}
