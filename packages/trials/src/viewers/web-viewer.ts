import { setTimeout } from 'node:timers/promises';
import type { Page } from 'playwright';
import type { WebApp } from '../apps/web-app';
import { OWNER } from '../server/owner';
import { findByName, listNames, listPlaces } from './page-names';
import { until } from './patience';
import { sameWays } from './same-ways';
import type { House, MenuPage, Viewer } from './viewer';

const LOOK_MS = 15_000;
const SAVED_MS = 1000;
const SEEN_MS = 400;
const MORE = 'Settings';
const FEWEST_LINKS = 5;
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

function namesOf(page: Page): Promise<string[]> {
  return page.evaluate(listNames, PRESSABLE);
}

async function adminLinks(page: Page): Promise<string[]> {
  const links = await page
    .locator('a[href^="/admin"]')
    .evaluateAll((all) => all.map((link) => link.getAttribute('href') ?? ''));
  return [...new Set(links)].filter((link) => link !== '/admin' && !link.includes('?'));
}

async function textsOf(page: Page): Promise<string[]> {
  const text = await page.locator('body').innerText();
  return text.split('\n').flatMap((line) => line.trim() || []);
}

/** A person at a computer or with a phone, in front of the web app of the house. */
export function webViewer(app: WebApp, house: House): Viewer {
  const look = async () => {
    const page = app.page();
    const names = await namesOf(page);
    return [...(await textsOf(page)), ...names];
  };
  const see = (words: RegExp, longestMs = LOOK_MS) =>
    until(`"${words.source}"`, longestMs, async () =>
      (await look()).find((text) => words.test(text)),
    );

  const choose = async (name: RegExp) => {
    const wanted = { selector: PRESSABLE, source: name.source };
    const found = await until(
      `${String(name)} to press`,
      LOOK_MS,
      async () => (await app.page().evaluateHandle(findByName, wanted)).asElement() ?? undefined,
    );
    await setTimeout(SEEN_MS);
    await found.click({ timeout: LOOK_MS });
  };

  const signIn = async (password: string) => {
    const page = app.page();
    await page.getByRole('textbox', { name: 'Email or username' }).fill(OWNER.username);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  };

  const wake = async () => {
    const { width, height } = app.page().viewportSize() ?? { width: 800, height: 600 };
    await app.page().mouse.move(width / 2, height / 2);
    await app.page().mouse.move(width / 2 + 20, height / 2 + 20);
  };

  const back = async () => {
    await app.page().keyboard.press('Escape');
  };

  const shown = async (name: RegExp) => {
    const button = app.page().getByRole('button', { name }).last();
    if (!(await button.isVisible())) {
      await app.page().getByRole('button', { name: MORE }).last().click({ timeout: LOOK_MS });
    }
    return button;
  };

  const control = async (name: RegExp, times = 1) => {
    await wake();
    for (let time = 0; time < times; time += 1) {
      await (await shown(name)).click({ timeout: LOOK_MS });
    }
  };

  return {
    ...sameWays({ see, choose, back, control }),
    app,
    house,
    see,
    choose,
    texts: () => textsOf(app.page()),
    arrive: async () => {
      await see(/^Sign in$/);
    },
    signIn: () => signIn(OWNER.password),
    signInWrong: async () => {
      await signIn('not-the-password');
      return (await app.page().getByRole('alert').first().innerText({ timeout: LOOK_MS })).trim();
    },
    back,
    open: async (page) => {
      await app.page().goto(house.server.url + PATHS[page]);
    },
    search: async (letters) => {
      await app
        .page()
        .getByRole('searchbox')
        .or(app.page().getByRole('textbox'))
        .first()
        .fill(letters);
    },
    speak: async (language) => {
      await app.page().goto(`${house.server.url}/account?section=preferences`);
      await choose(LANGUAGE_ROW);
      await choose(language);
      await until('the language on its row', LOOK_MS, async () =>
        (await look()).find((text) => LANGUAGE_ROW.test(text) && language.test(text)),
      );
      await setTimeout(SAVED_MS);
      await app.page().goto(house.server.url);
    },
    version: async () => {
      await app.page().goto(`${house.server.url}/about`);
      return see(/^v?\d+\.\d+\.\d+/);
    },
    layout: async () => {
      const { width, height } = app.page().viewportSize() ?? { width: 0, height: 0 };
      const things = await app.page().evaluate(listPlaces, PRESSABLE);
      return { screen: { x: 0, y: 0, width, height }, things };
    },
    administration: {
      pages: async () => {
        await app.page().goto(`${house.server.url}/admin`);
        await see(/^Dashboard$/);
        if ((await adminLinks(app.page())).length < FEWEST_LINKS) {
          await choose(/^Toggle Sidebar$|^Menu$/);
        }
        await until('the menu of the administration', LOOK_MS, async () =>
          (await adminLinks(app.page())).at(1),
        );
        return adminLinks(app.page());
      },
      open: async (page) => {
        await app.page().goto(house.server.url + page);
      },
    },
    control,
    watching: async () => app.page().url().includes('/watch/'),
  };
}
