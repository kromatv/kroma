import { expect, it } from 'vitest';
import { fakeBrowser } from '../apps/browser.fixture';
import { WebApp } from '../apps/web-app';
import { fakeHouse } from './house.fixture';
import { WebAdministration } from './web-administration';

const PAGES = ['/users', '/jobs', '/logs', '/server', '/modules'].map((path) => `/admin${path}`);

it('lists each page of the menu once, behind its button on a narrow screen', async () => {
  const { browser, went } = fakeBrowser(['/admin', ...PAGES, '/admin/jobs', '/admin/logs?late=1']);
  const app = new WebApp({ name: 'Chrome', browser, window: {} }, fakeHouse().house.server);
  await app.open();

  await expect(new WebAdministration(app).pages()).resolves.toEqual(PAGES);

  expect(went.at(-1)).toBe('http://localhost/admin');
});
