import { EventEmitter } from 'node:events';
import type { BrowserType, Page } from 'playwright';

type FakePage = Page & Pick<EventEmitter, 'emit'>;

/** A browser without a window. Each of its pages keeps where it went, and `links` gives those of the
 * page, which a press on any button opens. */
export function fakeBrowser(links: readonly string[] = []) {
  const pages: FakePage[] = [];
  const went: string[] = [];
  let isMenuOpen = false;
  const elements = () =>
    links.slice(0, isMenuOpen ? undefined : 2).map((href) => ({ getAttribute: () => href }));
  const button = {
    waitFor: async () => undefined,
    click: async () => {
      isMenuOpen = true;
    },
  };
  const newPage = async () => {
    const page: FakePage = Object.assign(Object.create(new EventEmitter()), {
      goto: async (url: string) => void went.push(url),
      url: () => went.at(-1) ?? '',
      close: async () => void went.push('closed'),
      screenshot: async ({ path }: { path: string }) => void went.push(path),
      locator: () => ({ evaluateAll: async (read: (all: unknown) => unknown) => read(elements()) }),
      getByText: () => ({ first: () => button }),
      getByRole: () => ({ first: () => button }),
    });
    pages.push(page);
    return page;
  };
  const running = { newContext: async () => ({ newPage }), close: async () => undefined };
  const browser: BrowserType = Object.assign(Object.create(null), { launch: async () => running });
  return { browser, pages, went };
}
