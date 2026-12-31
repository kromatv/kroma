import type { z } from 'zod';

const ANSWER_MS = 20_000;

/** A question asked of a server: `body` makes it a POST unless `method` says otherwise. */
export interface Question {
  readonly token?: string;
  readonly method?: string;
  readonly body?: unknown;
}

/** The answer of `path` under `/api`, read through `schema`. Throws on any refusal, in its words. */
export async function ask<S extends z.ZodType>(
  url: string,
  schema: S,
  { token, body, method = body === undefined ? 'GET' : 'POST' }: Question = {},
): Promise<z.infer<S>> {
  const answer = await fetch(url, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(ANSWER_MS),
  });
  const text = await answer.text();
  if (!answer.ok) {
    throw new Error(`${method} ${url}: HTTP ${answer.status} ${text.slice(0, 200)}`);
  }
  return schema.parse(text === '' ? null : JSON.parse(text));
}
