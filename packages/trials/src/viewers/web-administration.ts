import type { Page } from 'playwright';
import type { WebApp } from '../apps/web-app';
import type { TrialServer } from '../server/server';
import { until } from './patience';
import type { Administration } from './viewer';

const LOOK_MS = 15_000;
const FEWEST_LINKS = 5;

async function adminLinks(page: Page): Promise<string[]> {
  const links = await page
    .locator('a[href^="/admin"]')
    .evaluateAll((all) => all.map((link) => link.getAttribute('href') ?? ''));
  return [...new Set(links)].filter((link) => link !== '/admin' && !link.includes('?'));
}

/** The administration of the web app, whose menu is behind a button on a narrow screen. */
export class WebAdministration implements Administration {
  constructor(
    private readonly app: WebApp,
    private readonly server: TrialServer,
  ) {}

  async pages(): Promise<readonly string[]> {
    await this.open('/admin');
    const page = this.app.page();
    await page.getByText('Dashboard', { exact: true }).first().waitFor({ timeout: LOOK_MS });
    if ((await adminLinks(page)).length < FEWEST_LINKS) {
      await page
        .getByRole('button', { name: /^Toggle Sidebar$|^Menu$/ })
        .first()
        .click();
    }
    await until('the menu of the administration', LOOK_MS, async () =>
      (await adminLinks(page)).at(1),
    );
    return adminLinks(page);
  }

  async open(page: string): Promise<void> {
    await this.app.page().goto(this.server.url + page);
  }
}
