// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { putLook } from './kept-looks';
import { builtPage, SHEET } from './look-page.fixture';
import { showLook } from './show-look';

const LINKS = '<a href="/movies">Movies</a><a href="/shows">Series</a>';
const LOOK = `<link rel="stylesheet" href="${SHEET}"><main>${LINKS}</main>`;

let page: ReturnType<typeof builtPage>;

const shown = () => page.boot.shadowRoot?.querySelector<HTMLElement>('main') ?? null;
const isFront = () => page.boot.shadowRoot?.querySelector('slot') === null;
const styleOfLook = () =>
  [...document.head.querySelectorAll('style')].find(({ textContent }) =>
    textContent.includes('.kroma-boot'),
  );
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

async function openOnLook(reader = 'ada') {
  await putLook({ html: LOOK, reader, sheet: SHEET });
  void showLook(SHEET);
  await wait();
  page.boot.shadowRoot?.querySelector('link')?.dispatchEvent(new Event('load'));
  await wait();
}

beforeEach(() => {
  vi.useFakeTimers();
  history.replaceState(null, '', '/');
  vi.stubGlobal('requestIdleCallback', (done: () => void) => setTimeout(done, 20));
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: vi.fn(async () => []) },
  });
  styleOfLook()?.remove();
  page = builtPage();
});

describe('the page as it was last seen', () => {
  it('is shown in the place of the logo, once its style sheet is there', async () => {
    await putLook({ html: LOOK, reader: 'ada', sheet: SHEET });
    void showLook(SHEET);
    await wait();
    const early = page.boot.hasAttribute('data-early');

    page.boot.shadowRoot?.querySelector('link')?.dispatchEvent(new Event('load'));
    await wait();

    expect(early).toBe(true);
    expect(page.boot.hasAttribute('data-early')).toBe(false);
  });

  it('is not shown to another account', async () => {
    await openOnLook('grace');

    expect(page.boot.shadowRoot).toBeNull();
    expect(styleOfLook()).toBeUndefined();
  });

  it('is not shown over an app that drew first', async () => {
    page.routes.innerHTML = '<main></main>';

    await openOnLook();

    expect(page.boot.shadowRoot).toBeNull();
  });

  it('waits for a page still being read', async () => {
    const written = document.body.innerHTML;
    document.body.innerHTML = '';
    await openOnLook();

    document.body.innerHTML = written;
    await wait(10);

    expect(document.querySelector('.kroma-boot')?.shadowRoot).not.toBeNull();
  });

  it('leaves the logo in a browser that keeps nothing', async () => {
    vi.stubGlobal('caches', undefined);

    await showLook(SHEET);

    expect(page.boot.shadowRoot).toBeNull();
    expect(styleOfLook()).toBeUndefined();
  });
});

describe('the hand over to the app', () => {
  it('waits until the app has drawn every link of the look', async () => {
    await openOnLook();
    page.routes.innerHTML = '<a href="/movies">Movies</a>';
    await wait(100);
    const early = isFront();

    page.routes.insertAdjacentHTML('beforeend', '<a href="/shows">Series</a>');
    await wait(20);

    expect(early).toBe(true);
    expect(isFront()).toBe(false);
  });

  it('sees a link that lands deep in the page', async () => {
    await openOnLook();
    page.routes.innerHTML = '<main><a href="/movies">Movies</a></main>';
    await wait(100);

    page.routes.firstElementChild?.insertAdjacentHTML('beforeend', '<a href="/shows">Series</a>');
    await wait(20);

    expect(isFront()).toBe(false);
  });

  it('waits a second at most', async () => {
    await openOnLook();
    page.routes.innerHTML = '<a href="/movies">Movies</a>';
    await wait(999);
    const early = isFront();

    await wait(1);

    expect(early).toBe(true);
    expect(isFront()).toBe(false);
  });

  it.each(['pointerdown', 'keydown', 'scroll'])('is made at once on a %s', async (type) => {
    await openOnLook();
    page.routes.innerHTML = '<a href="/movies">Movies</a>';
    await wait();

    window.dispatchEvent(new Event(type));
    await wait();

    expect(isFront()).toBe(false);
  });

  it('hears a press the page keeps to itself', async () => {
    await openOnLook();
    page.routes.innerHTML = '<a href="/movies">Movies</a>';
    page.routes.addEventListener('pointerdown', (event) => event.stopPropagation());
    await wait();

    page.routes.firstElementChild?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await wait();

    expect(isFront()).toBe(false);
  });

  it('opens nothing for a press beside the links', async () => {
    const opened = vi.fn((event: Event) => event.preventDefault());
    await openOnLook();
    shown()?.click();

    page.routes.innerHTML = `<a>nowhere</a>${LINKS}`;
    page.routes.addEventListener('click', opened);
    await wait(20);

    expect(opened).not.toHaveBeenCalled();
  });

  it('opens in the app the link that was pressed in the look', async () => {
    const opened = vi.fn((event: Event) => event.preventDefault());
    await openOnLook();
    const press = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
    shown()?.querySelector('[href="/shows"]')?.dispatchEvent(press);

    page.routes.innerHTML = LINKS;
    page.routes.querySelector('[href="/shows"]')?.addEventListener('click', opened);
    await wait(20);

    expect(press.defaultPrevented).toBe(true);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('lets the app play its entrances again a second later', async () => {
    await openOnLook();
    page.routes.innerHTML = LINKS;
    await wait(20);
    const rules = styleOfLook()?.textContent;

    await wait(1000);

    expect(rules).toContain('.kroma-routes *{animation-delay');
    expect(styleOfLook()).toBeUndefined();
  });

  it('hands over without an idle moment to wait for in a browser that tells none', async () => {
    Reflect.deleteProperty(window, 'requestIdleCallback');
    await openOnLook();
    page.routes.innerHTML = LINKS;
    await wait(299);
    const early = isFront();

    await wait(1);

    expect(early).toBe(true);
    expect(isFront()).toBe(false);
  });
});
