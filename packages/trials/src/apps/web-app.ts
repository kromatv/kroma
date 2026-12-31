import type { Browser, BrowserContext, BrowserContextOptions, BrowserType, Page } from 'playwright';
import type { TrialApp } from './app';

/** The browser a web app is opened in, and the window a person gives it. */
export interface Seat {
  readonly name: string;
  readonly browser: BrowserType;
  readonly window: BrowserContextOptions;
}

/** The web app of a server in a browser. */
export interface WebApp extends TrialApp {
  /** The tab it is open in now. */
  page(): Page;
}

const FAILED = /Failed to load resource|WebSocket connection to/;

/** The web app served at `url`, opened from `seat`. */
export function webApp({ name, browser, window }: Seat, url: string): WebApp {
  const found: string[] = [];
  let running: Browser | undefined;
  let context: BrowserContext | undefined;
  let tab: Page | undefined;

  const newTab = async () => {
    const page = await context?.newPage();
    page?.on('pageerror', ({ message }) => found.push(message));
    page?.on('console', (message) => {
      if (message.type() === 'error' && !FAILED.test(message.text())) {
        found.push(message.text());
      }
    });
    await page?.goto(url);
    tab = page;
  };
  const page = () => {
    if (tab === undefined) {
      throw new Error(`${name} is not open`);
    }
    return tab;
  };
  return {
    name,
    page,
    open: async () => {
      await running?.close();
      running = await browser.launch({ executablePath: process.env.KROMA_TRIALS_BROWSER });
      context = await running.newContext(window);
      await newTab();
    },
    reopen: async () => {
      await tab?.close();
      await newTab();
    },
    picture: async (file) => {
      await page().screenshot({ path: file });
    },
    trouble: async () => found,
    close: async () => {
      await running?.close();
    },
  };
}
