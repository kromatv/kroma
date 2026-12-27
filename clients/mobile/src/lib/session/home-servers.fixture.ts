import type { User } from '@kromatv/client/accounts';
import { signedInUser } from '@kromatv/client/test';
import { createQueryClient, type QueryClient } from '@kromatv/client/query';
import { deferred } from '#mobile/lib/deferred.fixture';

interface Reply {
  status?: number;
  json?: unknown;
}

interface Asked {
  call: string;
  body: unknown;
  locale: string | null;
  authorization: string | null;
}

type Answer = Reply | Promise<Reply>;

const replies = new Map<string, Answer>();

/** Every request the phone sent, oldest first. */
export const asked: Asked[] = [];

/** Has the servers answer `call`, `POST https://attic/auth/login` say, with
 *  `answer`. A call nobody set up fails as an unreachable server does. */
export function serve(call: string, answer: Answer): void {
  replies.set(call, answer);
}

/** Has the servers keep `call` waiting until the function it returns gives the answer. */
export function holdBack(call: string): (answer: Reply) => void {
  const { promise, resolve } = deferred<Reply>();
  serve(call, promise);
  return resolve;
}

/** Takes every server off the network and forgets what was asked. */
export function resetServers(): void {
  replies.clear();
  asked.length = 0;
}

/** The bodies sent to `call`, oldest first. */
export function sentTo(call: string): unknown[] {
  return asked.filter((request) => request.call === call).map((request) => request.body);
}

const cancelled = (signal?: AbortSignal | null) =>
  new Promise<never>((_, reject) => {
    signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });

function record(call: string, init: RequestInit): void {
  const headers = new Headers(init.headers);
  asked.push({
    call,
    body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
    locale: headers.get('Accept-Language'),
    authorization: headers.get('Authorization'),
  });
}

const answered: typeof globalThis.fetch = async (input, init = {}) => {
  const { method = 'GET', signal } = init;
  const url = input instanceof Request ? input.url : input.toString();
  const call = `${method} ${url.replace('/api/', '/')}`;
  record(call, init);
  const answer = replies.get(call);
  if (!answer) {
    throw new TypeError('Network request failed');
  }
  const { status = 200, json = {} } = await Promise.race([answer, cancelled(signal)]);
  return new Response(status === 204 ? null : JSON.stringify(json), { status });
};

/** The phone's client factory, talking to these servers. */
export function makeClient(baseUrl: string, locale?: string): QueryClient {
  return createQueryClient({ baseUrl, locale, fetch: answered });
}

/** A person of the household, as a server describes them. */
export function person(name: string, over: Partial<User> = {}): User {
  return signedInUser({ id: name, username: name, permissions: [], ...over });
}
