const CACHE = 'kroma-shell';
const PAGE = '/';
const NEAR_MS = 50;
const ANSWER_MS = 4000;
const DIRECT = 'direct';
const HASHED = /\/assets\/[\w.-]+/g;

const openShell = () => caches.open(CACHE);

const isDown = ({ status }: Response) => status >= 500;

const later = (ms: number) => new Promise<undefined>((resolve) => setTimeout(resolve, ms));

const askShell = () => fetch(PAGE, { headers: { accept: 'text/html' }, cache: 'no-cache' });

async function keptOf(asked: RequestInfo): Promise<Response | undefined> {
  try {
    return await (await openShell()).match(asked);
  } catch {
    return undefined;
  }
}

/** Whether `request` opens a page of the app, which is one document whatever the
 *  address, and not a file or an answer of the server. */
export function isAppPage(request: Pick<Request, 'mode' | 'url'>, origin: string): boolean {
  const asked = new URL(request.url);
  const isServed = /^\/(api|modules)\/|\.\w+$/.test(asked.pathname);
  return request.mode === 'navigate' && asked.origin === origin && !isServed;
}

/** Whether `request` opens a `directAddress`. */
export function isLeftToBrowser(request: Pick<Request, 'mode' | 'url'>): boolean {
  return request.mode === 'navigate' && new URL(request.url).searchParams.has(DIRECT);
}

/** The address that has the browser ask for `page` by itself, and show what the
 *  network answers when that is not the app. */
export function directAddress(page: string): string {
  const direct = new URL(page);
  direct.searchParams.set(DIRECT, '1');
  return direct.href;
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

/** Whether the server hands out the app's document now. */
export async function isAppServed(): Promise<boolean> {
  const answer = await Promise.race([askShell(), later(ANSWER_MS)]);
  return answer !== undefined && !isDown(answer);
}

/** Has the next visit start from the server's current build. A server that does
 *  not answer has none to start from, so what is kept stays. */
export async function forgetForNewest(): Promise<void> {
  if (await isAppServed()) {
    await forgetShell();
  }
}

/** Keeps the document the server hands out now, for the visits to come. */
export async function fetchShell(): Promise<void> {
  const answer = await askShell();
  if (answer.ok) {
    await keepShell(answer);
  }
}

/** The file of the app's build, from the kept shell when it is one of its own. */
export async function answerAsset(request: Request): Promise<Response> {
  return (await keptOf(request)) ?? fetch(request);
}

/** The document of the app: the server's when it answers at once, the kept one
 *  when it is far, slow or down. `asked` is the request to the server, already
 *  on its way. With nothing kept and no answer, the browser is sent to ask for
 *  `page` by itself: it alone can show what stands in the way, as the page of a
 *  network that blocks this address. */
export async function answerPage(asked: Promise<Response>, page: string): Promise<Response> {
  const kept = await keptOf(PAGE);
  if (!kept) {
    return asked.catch(() => Response.redirect(directAddress(page)));
  }
  const near = asked.then(
    (answer) => (isDown(answer) ? kept : answer),
    () => kept,
  );
  return Promise.race([near, later(NEAR_MS).then(() => kept)]);
}

/** What the server's answer changes for the next visit. One that is no document
 *  of the app, as a sign-in page put before the server, forgets what was kept. */
export async function learnShell(asked: Promise<Response>): Promise<void> {
  const answer = await asked;
  if (answer.ok) {
    await keepShell(answer);
  } else if (!isDown(answer)) {
    await forgetShell();
  }
}
