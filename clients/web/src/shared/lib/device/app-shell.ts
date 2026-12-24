const CACHE = 'kroma-shell';
const PAGE = '/';
const NEAR_MS = 150;
const HASHED = /\/assets\/[\w.-]+/g;

const openShell = () => caches.open(CACHE);

/** Whether `request` opens a page of the app, which is one document whatever the
 *  address, and not a file or an answer of the server. */
export function isAppPage(request: Pick<Request, 'mode' | 'url'>, origin: string): boolean {
  const asked = new URL(request.url);
  const isServed = /^\/(api|modules)\/|\.\w+$/.test(asked.pathname);
  return request.mode === 'navigate' && asked.origin === origin && !isServed;
}

/** Whether `request` asks for a file of the app's build. */
export function isAppAsset(request: Pick<Request, 'url'>, origin: string): boolean {
  const asked = new URL(request.url);
  return asked.origin === origin && asked.pathname.startsWith('/assets/');
}

async function isChanged(cache: Cache, html: string): Promise<boolean> {
  const kept = await cache.match(PAGE);
  return (await kept?.text()) !== html;
}

/** Keeps `answer` as the app's document once every file it names is here too, so
 *  what is kept always starts. A document that names no built file, as a
 *  development server's, is left alone. */
export async function keepShell(answer: Response): Promise<void> {
  const html = await answer.text();
  const files = new Set(html.match(HASHED));
  const cache = await openShell();
  if (files.size === 0 || !(await isChanged(cache, html))) {
    return;
  }
  const held = new Set((await cache.keys()).map(({ url }) => new URL(url).pathname));
  await cache.addAll([...files].filter((file) => !held.has(file)));
  await cache.put(PAGE, new Response(html, { headers: { 'content-type': 'text/html' } }));
  const stale = [...held].filter((file) => file !== PAGE && !files.has(file));
  await Promise.all(stale.map((file) => cache.delete(file)));
}

/** Has the next visit start from the server. */
export async function forgetShell(): Promise<void> {
  await caches.delete(CACHE);
}

/** Keeps the document the server hands out now, for the visits to come. */
export async function fetchShell(): Promise<void> {
  const answer = await fetch(PAGE, { headers: { accept: 'text/html' }, cache: 'no-cache' });
  if (answer.ok) {
    await keepShell(answer);
  }
}

/** The file of the app's build, from the kept shell when it is one of its own. */
export async function answerAsset(request: Request): Promise<Response> {
  const cache = await openShell();
  return (await cache.match(request)) ?? fetch(request);
}

const isDown = ({ status }: Response) => status >= 500;

const later = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The document of the app: the server's when it answers at once, the kept one
 *  when it is far, slow or down. `asked` is the request to the server, already
 *  on its way. An answer that is no document of the app, as a sign-in page put
 *  before the server, forgets what was kept. */
export async function answerPage(asked: Promise<Response>): Promise<Response> {
  const cache = await openShell();
  const kept = await cache.match(PAGE);
  if (!kept) {
    return asked;
  }
  const near = asked.then(
    (answer) => (isDown(answer) ? kept : answer),
    () => kept,
  );
  return Promise.race([near, later(NEAR_MS).then(() => kept)]);
}

/** What the server's answer changes for the next visit. */
export async function learnShell(asked: Promise<Response>): Promise<void> {
  const answer = await asked;
  if (answer.ok) {
    await keepShell(answer);
  } else if (!isDown(answer)) {
    await forgetShell();
  }
}
