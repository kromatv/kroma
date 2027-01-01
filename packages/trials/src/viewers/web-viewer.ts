import { setTimeout } from 'node:timers/promises';
import type { Locator, Page } from 'playwright';
import type { WebApp } from '../apps/web-app';
import { inTurn } from '../in-turn';
import { OWNER } from '../server/owner';
import { findByName, listNames, listPlaces } from './page-names';
import { until } from './patience';
import { SameWays } from './same-ways';
import type { Administration, Aim, House, Layout, MenuPage, Slide, Viewer } from './viewer';
import { WebAdministration } from './web-administration';

const LOOK_MS = 15_000;
const SAVED_MS = 1000;
const SEEN_MS = 400;
const MORE = 'Settings';
const PATHS: Record<MenuPage, string> = {
  Home: '/',
  Movies: '/movies',
  Series: '/shows',
  Genres: '/genres',
  'My list': '/my-list',
  Search: '/search',
};
const LANGUAGE_ROW = /: (English|Français|العربية)$/;
const PRESSABLE =
  'a, button, [role=button], [role=menuitem], [role=menuitemradio], [role=option], [role=tab], [role=radio], [role=link], [role=combobox]';

function drawnAgain(error: unknown): undefined {
  if (!String(error).includes('not attached')) {
    throw error;
  }
}

/** A person at a computer or with a phone, in front of the web app of the house. */
export class WebViewer extends SameWays implements Viewer {
  readonly administration: Administration;

  constructor(
    readonly app: WebApp,
    readonly house: House,
  ) {
    super();
    this.administration = new WebAdministration(app);
  }

  async arrive(): Promise<void> {
    await this.see(/^Sign in$/);
  }

  signIn(): Promise<void> {
    return this.signInWith(OWNER.password);
  }

  async signInWrong(): Promise<string> {
    await this.signInWith('not-the-password');
    const answer = this.page().getByRole('alert').first();
    return (await answer.innerText({ timeout: LOOK_MS })).trim();
  }

  async texts(): Promise<string[]> {
    const text = await this.page().locator('body').innerText();
    return text.split('\n').flatMap((line) => line.trim() || []);
  }

  see(words: RegExp, longestMs = LOOK_MS): Promise<string> {
    return until(`"${words.source}"`, longestMs, async () =>
      (await this.look()).find((text) => words.test(text)),
    );
  }

  async choose(name: RegExp): Promise<void> {
    const wanted = { selector: PRESSABLE, source: name.source };
    await until(`${String(name)} to press`, LOOK_MS, async () => {
      const found = (await this.page().evaluateHandle(findByName, wanted)).asElement();
      await setTimeout(SEEN_MS);
      return found?.click({ timeout: LOOK_MS }).then(() => true, drawnAgain);
    });
  }

  back(): Promise<void> {
    return this.page().keyboard.press('Escape');
  }

  async open(page: MenuPage): Promise<void> {
    await this.goTo(PATHS[page]);
  }

  async search(letters: string): Promise<void> {
    const field = this.page().getByRole('searchbox').or(this.page().getByRole('textbox'));
    await field.first().fill(letters);
  }

  async speak(language: RegExp): Promise<void> {
    await this.goTo('/account?section=preferences');
    await this.choose(LANGUAGE_ROW);
    await this.choose(language);
    await until('the language on its row', LOOK_MS, async () =>
      (await this.look()).find((text) => LANGUAGE_ROW.test(text) && language.test(text)),
    );
    await setTimeout(SAVED_MS);
    await this.goTo('/');
  }

  async version(): Promise<string> {
    await this.goTo('/about');
    return this.see(/^v?\d+\.\d+\.\d+/);
  }

  async layout(): Promise<Layout> {
    const { width, height } = this.page().viewportSize() ?? { width: 0, height: 0 };
    const things = await this.page().evaluate(listPlaces, PRESSABLE);
    return { screen: { x: 0, y: 0, width, height }, things };
  }

  async control(name: RegExp, times = 1): Promise<void> {
    await this.wake();
    await inTurn(Array.from({ length: times }), async () =>
      (await this.shown(name)).click({ timeout: LOOK_MS }),
    );
  }

  async slide({ to, of }: Slide): Promise<Aim> {
    await this.wake();
    const bar = this.page().getByRole('slider', { name: 'Seek bar' });
    const { width, height } = (await bar.boundingBox()) ?? { width: 0, height: 0 };
    await bar.click({ position: { x: (width * to) / of, y: height / 2 }, timeout: LOOK_MS });
    return { to };
  }

  async watching(): Promise<boolean> {
    return this.page().url().includes('/watch/');
  }

  private page(): Page {
    return this.app.page();
  }

  private async goTo(path: string): Promise<void> {
    await this.page().goto(this.house.server.url + path);
  }

  private async look(): Promise<string[]> {
    const names = await this.page().evaluate(listNames, PRESSABLE);
    return [...(await this.texts()), ...names];
  }

  private async signInWith(password: string): Promise<void> {
    await this.page().getByRole('textbox', { name: 'Email or username' }).fill(OWNER.username);
    await this.page().getByRole('textbox', { name: 'Password' }).fill(password);
    await this.page().getByRole('button', { name: 'Sign in', exact: true }).click();
  }

  private async wake(): Promise<void> {
    const { width, height } = this.page().viewportSize() ?? { width: 800, height: 600 };
    await this.page().mouse.move(width / 2, height / 2);
    await this.page().mouse.move(width / 2 + 20, height / 2 + 20);
  }

  private async shown(name: RegExp): Promise<Locator> {
    const button = this.page().getByRole('button', { name }).last();
    if (!(await button.isVisible())) {
      const more = this.page().getByRole('button', { name: MORE }).last();
      await more.click({ timeout: LOOK_MS });
    }
    return button;
  }
}
