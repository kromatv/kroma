declare global {
  interface Window {
    kromaAnswers?: Map<string, Promise<Response | null>>;
  }
}

const answersHere = () => globalThis.window?.kromaAnswers;

const addressOf = (input: RequestInfo | URL) =>
  input instanceof Request ? input.url : new URL(input, location.origin).href;

const usable = (answer: Response) => (answer.ok ? answer : null);

export interface AheadOptions {
  headers?: HeadersInit;
  /** What to ask for beside the path, which the app's own request leaves out. */
  search?: string;
}

/** Asks the server for `path` before the app has loaded, and keeps the answer
 * for the first request the app makes for it. */
export function askAhead(path: string, { headers, search = '' }: AheadOptions = {}): void {
  const { href } = new URL(path, location.origin);
  window.kromaAnswers ??= new Map();
  window.kromaAnswers.set(
    href,
    fetch(href + search, { headers }).then(usable, () => null),
  );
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
