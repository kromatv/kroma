import { Health } from '@kromatv/client/media';

const TURNED_AWAY = new Set([401, 403]);

const open = new Set<string>();

const baseOf = (url: string) => [...open].find((base) => url.startsWith(`${base}/`));

/** Whether what is at `url` can be asked for with `fetchApart` without a detour. */
export const isApart = (url: string): boolean => baseOf(url) !== undefined;

/** Opens the connection `fetchApart` uses to the server at `base`, and counts on
 * it once the server has answered there. */
export async function openApart(base: string): Promise<void> {
  const answer = await withoutCookies(`${base}/api/health`).catch(() => null);
  const health = answer?.ok ? await answer.json().catch(() => null) : null;
  if (Health.safeParse(health).success) {
    open.add(base);
  }
}

/** Asks for a piece of a film, on a connection that carries nothing but films
 * where the server is known to answer on one. What the page asks for meanwhile
 * then never waits behind the film. */
export async function fetchApart(url: string, init?: RequestInit): Promise<Response> {
  const base = baseOf(url);
  if (base === undefined) {
    return fetch(url, init);
  }
  const answer = await withoutCookies(url, init);
  if (!isTurnedAway(answer)) {
    return answer;
  }
  open.delete(base);
  return fetch(url, init);
}

// A browser never puts requests that carry cookies and requests that carry none
// on the same connection.
const withoutCookies = (url: string, init?: RequestInit) =>
  fetch(url, { ...init, credentials: 'omit', redirect: 'manual' });

const isTurnedAway = ({ type, status }: Response) =>
  type === 'opaqueredirect' || TURNED_AWAY.has(status);
