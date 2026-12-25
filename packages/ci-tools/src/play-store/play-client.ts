import { z } from 'zod';
import { ApiError, type Fetch, jsonCall } from '../json-call';

const HOST = 'https://androidpublisher.googleapis.com';
const APP = 'androidpublisher/v3/applications/tv.kroma.app';

const ErrorBody = z.object({ error: z.object({ message: z.string() }) });

/** The Android Publisher API for `tv.kroma.app`, every answer checked against a schema. */
export interface Play {
  get<T>(path: string, schema: z.ZodType<T>): Promise<T>;
  post<T>(path: string, schema: z.ZodType<T>): Promise<T>;
  put(path: string, body: unknown): Promise<void>;
  upload<T>(path: string, file: Buffer, schema: z.ZodType<T>): Promise<T>;
}

interface Content {
  prefix?: string;
  type: string;
  body: string | Buffer;
}

function explain(body: unknown): string {
  const parsed = ErrorBody.safeParse(body);
  return parsed.success ? parsed.data.error.message : 'no error detail';
}

const busy = (status: number) => status === 429 || status === 503;

function send(token: string, fetcher: Fetch) {
  return async (method: string, path: string, content?: Content) => {
    const headers = {
      authorization: `Bearer ${token}`,
      ...(content && { 'content-type': content.type }),
    };
    const url = `${HOST}${content?.prefix ?? ''}/${APP}/${path}`;
    const init = () => Promise.resolve({ method, headers, body: content?.body });
    const answer = await jsonCall(fetcher, { url, init, retryable: busy });
    if (!answer.ok) {
      throw new ApiError(answer.status, explain(answer.body), `Google Play ${method} ${path}`);
    }
    return answer.body;
  };
}

/** A client that carries `token`. `fetcher` stands in for the network in tests. */
export function playClient(token: string, fetcher: Fetch = fetch): Play {
  const call = send(token, fetcher);
  return {
    get: async (path, schema) => schema.parse(await call('GET', path)),
    post: async (path, schema) => schema.parse(await call('POST', path)),
    put: async (path, body) => {
      await call('PUT', path, { type: 'application/json', body: JSON.stringify(body) });
    },
    upload: async (path, file, schema) => {
      const content = { prefix: '/upload', type: 'application/octet-stream', body: file };
      return schema.parse(await call('POST', `${path}?uploadType=media`, content));
    },
  };
}
