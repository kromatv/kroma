import { vi } from 'vitest';

/** One request a page made of Lingua's API: `PUT /api/edits`, and what it carried. */
export interface Asked {
  call: string;
  body: unknown;
}

type Answer = () => Promise<Response>;

/** Answers with `json`, as the API does when it did what was asked. */
export const does =
  (json: unknown): Answer =>
  () =>
    Promise.resolve(Response.json(json));

/** Answers with a refusal: its `status`, the sentence saying why, and what a save was blocked by. */
export const refuses =
  (status: number, error: string, issues?: readonly unknown[]): Answer =>
  () =>
    Promise.resolve(Response.json({ error, issues }, { status }));

/** A connection that drops. */
export const drops: Answer = () => Promise.reject(new TypeError('Failed to fetch'));

/** Stands in for Lingua's API, each `METHOD /path` answering as given, and hands back what the page asked, in order. */
export function apiAnswering(answers: Readonly<Record<string, Answer>>): Asked[] {
  const asked: Asked[] = [];
  vi.stubGlobal('fetch', (path: string, init: RequestInit = {}) => {
    const call = `${init.method ?? 'GET'} ${path}`;
    asked.push({ call, body: typeof init.body === 'string' ? JSON.parse(init.body) : null });
    return (answers[call] ?? drops)();
  });
  return asked;
}
