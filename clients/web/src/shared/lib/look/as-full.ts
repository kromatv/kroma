const LONGEST_MS = 1000;
const IDLE_MS = 300;
const TOUCHES = ['pointerdown', 'keydown', 'scroll'];

const linksIn = (page: ParentNode) =>
  [...page.querySelectorAll('a')].map((link) => link.getAttribute('href'));

function whenIdle(done: () => void): void {
  if ('requestIdleCallback' in window) {
    requestIdleCallback(done, { timeout: IDLE_MS });
  } else {
    setTimeout(done, IDLE_MS);
  }
}

function firstDraw(routes: Element): Promise<void> {
  return new Promise((resolve) => {
    const watch = new MutationObserver(() => {
      watch.disconnect();
      resolve();
    });
    watch.observe(routes, { childList: true });
  });
}

function onceItHolds(links: readonly (string | null)[], page: Element, done: () => void): void {
  const watch = new MutationObserver(() => check());
  const check = () => {
    const drawn = new Set(linksIn(page));
    if (links.every((link) => drawn.has(link))) {
      watch.disconnect();
      whenIdle(done);
    }
  };
  watch.observe(page, { childList: true, subtree: true });
  check();
}

/** Settles once the app has drawn in `routes` every link of `look`. After its
 *  first draw it waits a second at most for the last of them, and no longer once
 *  the page is pressed, typed at or scrolled. */
export async function asFullAs(look: ParentNode, routes: Element): Promise<void> {
  const links = linksIn(look);
  await firstDraw(routes);
  const over = new AbortController();
  const { signal } = over;
  const settle = () => over.abort();
  setTimeout(settle, LONGEST_MS);
  TOUCHES.forEach((type) => window.addEventListener(type, settle, { capture: true, signal }));
  onceItHolds(links, routes, settle);
  await new Promise((done) => signal.addEventListener('abort', done));
}
