declare global {
  interface Window {
    kromaAnswers?: Map<string, Promise<Response | null>>;
  }
}

const KEPT_MS = 20_000;
const JSON_BODY = { 'Content-Type': 'application/json' };

const answersHere = () => globalThis.window?.kromaAnswers;

const addressOf = (input: RequestInfo | URL) =>
  input instanceof Request ? input.url : new URL(input, location.origin).href;

const usable = (answer: Response) => (answer.ok ? answer : null);

export interface AheadOptions {
  headers?: Record<string, string>;
  /** What to ask for beside the path, which the app's own request leaves out. */
  search?: string;
  /** What to post, for a path that is not read but posted to. */
  body?: object;
  /** How long the app may still take the answer. 20 seconds by default. */
  keptMs?: number;
}

/** Asks the server for `path` before the app has loaded, and keeps the answer
 * a while for the first request the app makes for it. Gives it too, to read a
 * copy of, or null when it is no success. */
export function askAhead(
  path: string,
  { headers, search = '', body, keptMs = KEPT_MS }: AheadOptions = {},
): Promise<Response | null> {
  const { href } = new URL(path, location.origin);
  const init = body
    ? { method: 'POST', headers: { ...JSON_BODY, ...headers }, body: JSON.stringify(body) }
    : { headers };
  const answer = fetch(href + search, init).then(usable, () => null);
  window.kromaAnswers ??= new Map();
  window.kromaAnswers.set(href, answer);
  setTimeout(() => answersHere()?.delete(href), keptMs);
  return answer;
}

/** `fetch`, which hands out what was asked for ahead, each answer once. */
export function withAnswersAhead(fetchFn: typeof globalThis.fetch): typeof globalThis.fetch {
  return async (input, init) => {
    const href = addressOf(input);
    const answer = answersHere()?.get(href);
    answersHere()?.delete(href);
    return (await answer) ?? fetchFn(input, init);
  };
}
