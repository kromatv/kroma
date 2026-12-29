import { isSessionOf } from '@kromatv/client/accounts';
import { nextTask } from '#web/shared/lib/device/next-task';
import { asFullAs } from '#web/shared/lib/look/as-full';
import { lookHere } from '#web/shared/lib/look/kept-looks';

const FONTS = ['1em "Hanken Grotesk"', '1em "Schibsted Grotesk"'];
const EARLY = 'data-early';
const ENTERED = '{animation-delay:-1.5s!important;transition:none!important}';
const RULES = [
  '.kroma-boot img{visibility:hidden}',
  '.kroma-routes+.kroma-boot{display:block;position:fixed;inset:0;z-index:99}',
  '.kroma-routes:not(:empty)+.kroma-boot{pointer-events:none}',
  `.kroma-routes *${ENTERED}`,
].join('');
const RULES_INSIDE = `<style>*${ENTERED}:host([${EARLY}])>*{display:none}</style>`;
const ENTERING_MS = 1000;

async function inPage(selector: string): Promise<Element> {
  const found = document.querySelector(selector);
  if (found) {
    return found;
  }
  await nextTask();
  return inPage(selector);
}

function sheetsIn(root: ShadowRoot): Promise<unknown> {
  const links = [...root.querySelectorAll('link')];
  return Promise.all(
    links.map((link) => new Promise((done) => link.addEventListener('load', done))),
  );
}

async function reveal(root: ShadowRoot): Promise<void> {
  root.host.toggleAttribute(EARLY, true);
  await sheetsIn(root);
  await Promise.all(FONTS.map((font) => document.fonts.load(font)));
  root.host.removeAttribute(EARLY);
}

function onePressIn(root: ShadowRoot): (routes: Element) => void {
  let pressed: string | null | undefined;
  root.addEventListener('click', (event) => {
    event.preventDefault();
    const link = event.composedPath().find((at) => at instanceof HTMLAnchorElement);
    pressed = link?.getAttribute('href');
  });
  return (routes) => {
    const links = [...routes.querySelectorAll('a')];
    links.find((link) => link.getAttribute('href') === pressed)?.click();
  };
}

async function handOver(root: ShadowRoot, routes: Element): Promise<void> {
  const openPressed = onePressIn(root);
  await asFullAs(root, routes);
  openPressed(routes);
  root.innerHTML = '<slot></slot>';
  await new Promise((done) => setTimeout(done, ENTERING_MS));
}

async function drawLook(sheet: string): Promise<void> {
  const look = await lookHere(sheet);
  if (!look || !isSessionOf(look.reader)) {
    return;
  }
  const boot = await inPage('.kroma-boot');
  const routes = await inPage('.kroma-routes');
  if (!routes.firstChild) {
    const root = boot.attachShadow({ mode: 'open' });
    root.innerHTML = RULES_INSIDE + look.html;
    void reveal(root);
    await handOver(root, routes);
  }
}

/** Shows the page as it was last seen in this browser, in the place of the logo,
 *  until the app has drawn it. A link pressed meanwhile is opened by the app.
 *  `sheet` is the address of the style sheet the app is drawn with. */
export async function showLook(sheet: string): Promise<void> {
  if (globalThis.caches) {
    const rules = document.createElement('style');
    rules.textContent = RULES;
    document.head.append(rules);
    await drawLook(sheet).catch(() => undefined);
    rules.remove();
  }
}
