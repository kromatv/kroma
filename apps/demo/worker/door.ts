import { type SignedIn, signIn } from './account';
import type { Env } from './env';
import { refusalOf } from './gate';
import {
  cookieOf,
  NO_COOKIE,
  nameOfAddress,
  newCopyName,
  type Visitor,
  visitorOf,
} from './visitor';

const OWN = '/_demo/';
const TV = '/tv/';
// The page around the clients keeps these; the server's own would take its place.
const PAGE_FILES = /^\/(favicon\.svg|_demo\/assets\/.+)$/;
const NEVER_SERVED = new Set(['/sw.js']);

const REFUSED = {
  closed: 'This is closed in the demo.',
  upload: 'The demo takes no files.',
};

const refuse = (status: number, error: string) => Response.json({ error }, { status });

/** Whether the browser opens a page of its own, not one inside the demo's frame. */
function isOwnPage(request: Request): boolean {
  return request.method === 'GET' && request.headers.get('sec-fetch-dest') === 'document';
}

function file(env: Env, request: Request, path: string): Promise<Response> {
  return env.ASSETS.fetch(new Request(new URL(path, request.url), { headers: request.headers }));
}

/** The shared server films can only be watched on. It decides by itself what it answers. */
function watch(env: Env, request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const onward = new Request(`${env.WATCH_SERVER}${pathname}${search}`, request);
  onward.headers.delete('cookie');
  return fetch(onward);
}

interface Entrance {
  visitor: Visitor;
  session: SignedIn;
}

async function admit(env: Env, visitor: Visitor | null, from: string): Promise<Entrance> {
  const place = visitor && visitor !== 'watcher' ? visitor : { copy: newCopyName() };
  const session = await env.COPIES.getByName(place.copy)
    .enter(from)
    .catch(() => null);
  if (session) {
    return { visitor: place, session };
  }
  return { visitor: 'watcher', session: await signIn((request) => watch(env, request)) };
}

async function enter(env: Env, request: Request, visitor: Visitor | null): Promise<Response> {
  const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const from = await nameOfAddress(address, env.VISITOR_KEY);
  if (!(await env.ENTRANCE.limit({ key: from })).success) {
    return refuse(429, 'Too many visits at once. Try again in a minute.');
  }
  const entrance = await admit(env, visitor, from);
  return Response.json(
    { isWatchOnly: entrance.visitor === 'watcher', session: entrance.session },
    { headers: { 'set-cookie': await cookieOf(entrance.visitor, env.VISITOR_KEY) } },
  );
}

async function leave(env: Env, visitor: Visitor | null): Promise<Response> {
  if (visitor && visitor !== 'watcher') {
    await env.COPIES.getByName(visitor.copy).end();
  }
  return Response.json({ isOpen: false }, { headers: { 'set-cookie': NO_COOKIE } });
}

async function here(env: Env, visitor: Visitor | null): Promise<Response> {
  if (!visitor) {
    return Response.json({ isOpen: false, isWatchOnly: false });
  }
  const isWatchOnly = visitor === 'watcher';
  const isOpen = isWatchOnly || (await env.COPIES.getByName(visitor.copy).stay());
  return Response.json({ isOpen, isWatchOnly });
}

async function closePage(env: Env, visitor: Visitor | null): Promise<Response> {
  if (visitor && visitor !== 'watcher') {
    await env.COPIES.getByName(visitor.copy).closePage();
  }
  return new Response(null, { status: 204 });
}

/** What the demo's own page asks of the door. */
async function answerPage(env: Env, request: Request, visitor: Visitor | null) {
  if (request.method !== 'POST' || request.headers.get('sec-fetch-site') !== 'same-origin') {
    return refuse(404, 'Not found.');
  }
  switch (new URL(request.url).pathname.slice(OWN.length)) {
    case 'enter':
      return enter(env, request, visitor);
    case 'here':
      return here(env, visitor);
    case 'closed':
      return closePage(env, visitor);
    case 'leave':
      return leave(env, visitor);
    default:
      return refuse(404, 'Not found.');
  }
}

async function answerServer(env: Env, request: Request, visitor: Visitor | null) {
  if (!visitor) {
    return refuse(401, 'Open the demo first.');
  }
  const refusal = refusalOf(request);
  if (refusal) {
    return refuse(403, REFUSED[refusal]);
  }
  if (visitor !== 'watcher') {
    return env.COPIES.getByName(visitor.copy).fetch(request);
  }
  return new URL(request.url).pathname.startsWith('/api/')
    ? watch(env, request)
    : refuse(404, 'Not found.');
}

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (PAGE_FILES.test(pathname)) {
    return file(env, request, pathname);
  }
  if (isOwnPage(request)) {
    return file(env, request, '/');
  }
  if (pathname.startsWith(TV)) {
    return file(env, request, pathname);
  }
  if (NEVER_SERVED.has(pathname)) {
    return refuse(404, 'Not found.');
  }
  const visitor = await visitorOf(request, env.VISITOR_KEY);
  return pathname.startsWith(OWN)
    ? answerPage(env, request, visitor)
    : answerServer(env, request, visitor);
}

/** Keeps other sites from putting the demo in a frame of theirs. A socket's answer is left as
 * it came. */
function guard(answer: Response): Response {
  if (answer.status === 101) {
    return answer;
  }
  const guarded = new Response(answer.body, answer);
  guarded.headers.append('content-security-policy', "frame-ancestors 'self'");
  guarded.headers.set('x-robots-tag', 'noindex');
  return guarded;
}

export default {
  fetch: async (request: Request, env: Env) => guard(await route(request, env)),
};
