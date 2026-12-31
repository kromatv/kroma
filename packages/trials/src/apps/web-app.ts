import type { Browser, BrowserContext, BrowserContextOptions, BrowserType, Page } from 'playwright';
import { signInOwner } from '../server/owner';
import type { TrialServer } from '../server/server';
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
  readonly page: () => Page;
}

const FAILED =
  /Failed to load resource|WebSocket connection to|connection to the server at ws|ServiceWorker intercepted|loading dynamically imported module|disallowed MIME type|^JSHandle@object$/;

/** The web app of `server`, opened from `seat`. */
export function webApp({ name, browser, window }: Seat, server: TrialServer): WebApp {
  const found: string[] = [];
  let running: Browser | undefined;
  let context: BrowserContext | undefined;
  let tab: Page | undefined;

  const newTab = async () => {
    const page = await context?.newPage();
    const note = (words: string) => {
      if (!FAILED.test(words)) {
        found.push(`${words} (on ${new URL(page?.url() ?? server.url).pathname})`);
      }
    };
    page?.on('pageerror', ({ message, stack }) => note(`${message} ${stack?.slice(0, 600) ?? ''}`));
    page?.on('console', (message) => {
      if (message.type() === 'error') {
        note(message.text());
      }
    });
    await page?.goto(server.url);
    tab = page;
  };
  const page = () => {
    if (tab === undefined) {
      throw new Error(`${name} is not open`);
    }
    return tab;
  };
  const open = async () => {
    await running?.close();
    running = await browser.launch({ executablePath: process.env.KROMA_TRIALS_BROWSER });
    context = await running.newContext(window);
    await newTab();
  };
  const reopen = async () => {
    await tab?.close();
    await newTab();
  };
  const update = async (useIt: () => Promise<void>) => {
    await server.update?.(async () => {
      await signInOwner(server.url);
      await open();
      await useIt();
    });
    await reopen();
  };
  return {
    name,
    page,
    open,
    reopen,
    update: server.update === undefined ? undefined : update,
    picture: async (file) => {
      await page().screenshot({ path: file });
    },
    trouble: async () => found,
    close: async () => {
      await running?.close();
    },
  };
}
