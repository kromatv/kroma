// @vitest-environment jsdom
import { clearSession } from '@kromatv/client/accounts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keepLook } from './keep-look';
import { lookHere } from './kept-looks';
import { builtPage, SHEET } from './look-page.fixture';

let page: ReturnType<typeof builtPage>;

function place(selector: string, x: number, y: number) {
  const element = page.routes.querySelector(selector) ?? page.routes;
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, 10, 10));
}

async function keptPage(): Promise<HTMLElement> {
  await keepLook();
  const look = await lookHere(SHEET);
  const drawn = document.createElement('div');
  drawn.innerHTML = look?.html ?? '';
  return drawn;
}

beforeEach(() => {
  history.replaceState(null, '', '/');
  page = builtPage();
});

describe('keepLook', () => {
  it('keeps what is in view, and nothing under it or past its side', async () => {
    page.routes.innerHTML = '<main><h1>Home</h1><p id="low">low</p><p id="far">far</p></main>';
    place('#low', 0, innerHeight);
    place('#far', innerWidth, 0);

    const kept = await keptPage();

    expect(kept.querySelector('main')?.innerHTML).toBe('<h1>Home</h1>');
    expect(page.routes.querySelectorAll('p')).toHaveLength(2);
  });

  it('keeps it under the theme it was drawn in', async () => {
    page.routes.innerHTML = '<h1>Home</h1>';

    const kept = await keptPage();

    expect(kept.querySelector('[data-kroma-theme="dark"] > h1')?.textContent).toBe('Home');
  });

  it('keeps the rules written in the page beside its picture', async () => {
    const rules = document.createElement('style');
    rules.textContent = '.r-1 { color: red; }';
    document.body.append(rules);
    page.routes.innerHTML = '<h1 class="r-1">Home</h1>';

    const kept = await keptPage();

    const drawnBy = [...kept.querySelectorAll('style')].map((style) => style.textContent);
    expect(drawnBy.join('')).toContain('.r-1');
  });

  it('keeps the address of a style sheet of ours, and leaves out any other', async () => {
    for (const address of [location.origin + SHEET, 'https://elsewhere.test/a.css']) {
      const { sheet } = document.body.appendChild(document.createElement('style'));
      Object.defineProperty(sheet ?? {}, 'href', { value: address });
    }
    page.routes.innerHTML = '<h1>Home</h1>';

    const kept = await keptPage();

    const linked = [...kept.querySelectorAll('link')].map((link) => link.getAttribute('href'));
    expect(linked).toEqual([SHEET]);
  });

  it('shows the pictures that were still on their way', async () => {
    page.routes.innerHTML =
      '<div data-kroma-wait=""><img data-kroma-reveal="wait" src="/api/images/1.webp"></div>';

    const kept = await keptPage();

    expect(kept.querySelector('img')?.dataset.kromaReveal).toBe('shown');
    expect(kept.querySelector('[data-kroma-wait]')).toBeNull();
  });

  it('leaves out what does not draw by itself', async () => {
    page.routes.innerHTML = '<h1>Home</h1><canvas></canvas><iframe title="ad"></iframe>';

    const kept = await keptPage();

    expect(kept.querySelector('h1')).toBeInstanceOf(HTMLElement);
    expect(kept.querySelector('canvas, iframe')).toBeNull();
  });

  it.each([
    ['nobody is signed in', () => clearSession()],
    ['the page is read further down', () => vi.stubGlobal('scrollY', 300)],
    ['the page plays a film', () => page.routes.append(document.createElement('video'))],
    ['the app has drawn nothing', () => page.routes.replaceChildren()],
    ['the page comes from a development server', () => document.querySelector('link')?.remove()],
  ])('keeps nothing when %s', async (_, given) => {
    page.routes.innerHTML = '<h1>Home</h1>';
    given();

    await keepLook();

    expect(await page.store.paths('kroma-looks')).toEqual([]);
  });
});
