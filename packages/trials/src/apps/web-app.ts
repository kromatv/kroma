import type { Browser, BrowserContext, BrowserContextOptions, BrowserType, Page } from 'playwright';
import { signInOwner } from '../server/owner';
import type { HouseServer } from '../viewers/viewer';
import type { TrialApp } from './app';
import { opened } from './opened';

/** The browser a web app is opened in, and the window a person gives it. */
export interface Seat {
  readonly name: string;
  readonly browser: BrowserType;
  readonly window: BrowserContextOptions;
}

const EXPECTED =
  /Failed to load resource|WebSocket connection to|connection to the server at ws|ServiceWorker (intercepted|passed a promise)|(loading|fetch) dynamically imported module|disallowed MIME type|React error #418|^JSHandle@object$/;
const NOTE_LETTERS = 160;

/** The web app of a server in a browser. */
export class WebApp implements TrialApp {
  readonly name: string;
  readonly update?: (goAround: () => Promise<void>) => Promise<void>;
  private readonly found: string[] = [];
  private running: Browser | undefined;
  private context: BrowserContext | undefined;
  private tab: Page | undefined;

  constructor(
    private readonly seat: Seat,
    readonly server: HouseServer,
  ) {
    this.name = seat.name;
    if (server.update !== undefined) {
      this.update = (goAround) => this.updateServer(goAround);
    }
  }

  /** The tab it is open in now. */
  page(): Page {
    return opened(this.name, this.tab);
  }

  async open(): Promise<void> {
    await this.close();
    const { browser, window } = this.seat;
    this.running = await browser.launch({ executablePath: process.env.KROMA_TRIALS_BROWSER });
    this.context = await this.running.newContext(window);
    await this.openTab();
  }

  async reopen(): Promise<void> {
    await this.tab?.close();
    await this.openTab();
  }

  async picture(file: string): Promise<void> {
    await this.page().screenshot({ path: file });
  }

  async trouble(): Promise<string[]> {
    return this.found;
  }

  async close(): Promise<void> {
    await this.running?.close();
  }

  private async openTab(): Promise<void> {
    this.tab = await this.context?.newPage();
    const page = this.page();
    page.on('pageerror', ({ message }) => this.note(page, message));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        this.note(page, message.text());
      }
    });
    await page.goto(this.server.url);
  }

  private note(page: Page, words: string): void {
    if (!EXPECTED.test(words)) {
      const path = page.url().replace(this.server.url, '');
      this.found.push(`On ${path}: ${words.slice(0, NOTE_LETTERS)}`);
    }
  }

  private async updateServer(goAround: () => Promise<void>): Promise<void> {
    await this.server.update?.(async () => {
      await signInOwner(this.server.url);
      await this.open();
      await goAround();
    });
    await this.reopen();
  }
}
