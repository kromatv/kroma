import { loadSession } from '@kromatv/client/accounts';
import { putLook } from '#web/shared/lib/look/kept-looks';

const UNDRAWN = 'script,style,iframe,canvas,video,audio,object,embed,template,noscript';
const SHEET = 'link[rel="stylesheet"][href^="/assets/"]';
const FRAME = 'position:absolute;inset:0;overflow:hidden;background:var(--kroma-bg)';

function isBeyond(element: Element): boolean {
  const { top, left } = element.getBoundingClientRect();
  return top >= innerHeight || left >= innerWidth;
}

const elementsOf = (page: Element) => [...page.querySelectorAll('*')];

function dropBeyond(page: Element, copy: Element): void {
  const beyond = new Set(
    elementsOf(page).flatMap((element, at) => (isBeyond(element) ? [at] : [])),
  );
  elementsOf(copy)
    .filter((_, at) => beyond.has(at))
    .forEach((twin) => twin.remove());
}

const allIn = (copy: Element, selector: string) => [
  ...copy.querySelectorAll<HTMLElement>(selector),
];

function showPictures(copy: Element): void {
  for (const picture of allIn(copy, '[data-kroma-reveal]')) {
    picture.dataset.kromaReveal = 'shown';
  }
  for (const unit of allIn(copy, '[data-kroma-wait]')) {
    delete unit.dataset.kromaWait;
  }
}

function copyInView(routes: Element): Node {
  const copy = document.createElement('div');
  copy.append(...[...routes.children].map((child) => child.cloneNode(true)));
  dropBeyond(routes, copy);
  copy.querySelectorAll(UNDRAWN).forEach((element) => element.remove());
  showPictures(copy);
  const inside = document.createDocumentFragment();
  inside.append(...copy.childNodes);
  return inside;
}

function within(routes: Element, inside: Node): HTMLElement {
  const frame = document.createElement('div');
  frame.style.cssText = FRAME;
  let held = inside;
  for (let at = routes.parentElement; at && at !== document.body; at = at.parentElement) {
    const around = at.cloneNode(false);
    around.appendChild(held);
    held = around;
  }
  frame.append(held);
  return frame;
}

function sheetInLook({ href, cssRules }: CSSStyleSheet): string {
  if (href !== null) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL(href).pathname;
    return link.outerHTML;
  }
  const rules = document.createElement('style');
  rules.textContent = [...cssRules].map(({ cssText }) => cssText).join('');
  return rules.outerHTML;
}

const isOurs = ({ href }: CSSStyleSheet) => !href || href.startsWith(`${location.origin}/`);

function drawPage(routes: Element): string {
  const sheets = [...document.styleSheets].filter(isOurs).map(sheetInLook);
  return sheets.join('') + within(routes, copyInView(routes)).outerHTML;
}

function pageAtRest(): Element | null {
  const routes = document.querySelector('.kroma-routes:not(:empty)');
  const isAtRest = scrollY === 0 && !routes?.querySelector('video');
  return isAtRest ? routes : null;
}

/** Keeps what the page in use shows, for the next visit to open on. A page read
 *  further down is left as it was kept, since the next visit starts at its top,
 *  and one that plays a film is not kept. */
export async function keepLook(): Promise<void> {
  const session = loadSession();
  const routes = pageAtRest();
  const sheet = document.querySelector(SHEET)?.getAttribute('href');
  if (globalThis.caches && session && routes && sheet) {
    await putLook({ html: drawPage(routes), reader: session.user.id, sheet });
  }
}
