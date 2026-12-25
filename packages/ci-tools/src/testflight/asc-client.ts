import { z } from 'zod';
import { ApiError, type Fetch, jsonCall } from '../json-call';
import { type AscKey, ascToken } from './asc-token';

const API = 'https://api.appstoreconnect.apple.com/v1';

const Refusal = z.object({ code: z.string().optional(), detail: z.string().optional() });

const ErrorBody = z.object({
  errors: z.array(
    Refusal.extend({
      meta: z
        .object({ associatedErrors: z.record(z.string(), z.array(Refusal)).default({}) })
        .optional(),
    }),
  ),
});

/** A refusal from App Store Connect, with its HTTP status and Apple's own words. */
export class AscError extends ApiError {
  constructor(status: number, detail: string, request: string) {
    super(status, detail, `App Store Connect ${request}`);
  }
}

/** The App Store Connect REST API, every answer checked against a schema. */
export interface Asc {
  get<T>(path: string, schema: z.ZodType<T>): Promise<T>;
  post(path: string, body: unknown): Promise<void>;
  create<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T>;
}

/** The same API, with the calls that change or delete what is there. */
export interface AscEditor extends Asc {
  patch(path: string, body: unknown): Promise<void>;
  remove(path: string): Promise<void>;
}

function explain(body: unknown): string {
  const parsed = ErrorBody.safeParse(body);
  if (!parsed.success) {
    return 'no error detail';
  }
  const { errors } = parsed.data;
  const parts = errors.flatMap((e) => Object.values(e.meta?.associatedErrors ?? {}).flat());
  return [...errors, ...parts].map((e) => e.detail ?? e.code ?? '?').join('; ');
}

const retryable = (status: number) => status === 401 || status === 429 || status >= 500;

function send(key: AscKey, fetcher: Fetch) {
  return async (method: string, path: string, content?: unknown) => {
    const body = content === undefined ? undefined : JSON.stringify(content);
    const init = async () => ({
      method,
      headers: {
        authorization: `Bearer ${await ascToken(key)}`,
        'content-type': 'application/json',
      },
      body,
    });
    const answer = await jsonCall(fetcher, { url: `${API}/${path}`, init, retryable });
    if (!answer.ok) {
      const request = `${method} ${path.split('?')[0]}`;
      throw new AscError(answer.status, explain(answer.body), request);
    }
    return answer.body;
  };
}

/** A client signed with `key`. `fetcher` stands in for the network in tests. */
export function ascClient(key: AscKey, fetcher: Fetch = fetch): AscEditor {
  const call = send(key, fetcher);
  return {
    get: async (path, schema) => schema.parse(await call('GET', path)),
    post: async (path, body) => {
      await call('POST', path, body);
    },
    create: async (path, body, schema) => schema.parse(await call('POST', path, body)),
    patch: async (path, body) => {
      await call('PATCH', path, body);
    },
    remove: async (path) => {
      await call('DELETE', path);
    },
  };
}
