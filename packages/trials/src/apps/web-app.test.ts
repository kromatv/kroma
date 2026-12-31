import { expect, it, vi } from 'vitest';
import { fakeHouse } from '../viewers/house.fixture';
import { fakeBrowser } from './browser.fixture';
import { WebApp } from './web-app';

vi.mock('../server/owner', () => ({ signInOwner: async () => undefined }));

function newApp() {
  const { browser, pages, went } = fakeBrowser();
  const { house } = fakeHouse();
  const app = new WebApp({ name: 'Chrome', browser, window: {} }, house.server);
  return { app, pages, went };
}

it('opens the address of the server, and opens it again in a new tab', async () => {
  const { app, went } = newApp();

  await app.open();
  await app.reopen();
  await app.picture('home.png');
  await app.close();

  expect(went).toEqual(['http://localhost', 'closed', 'http://localhost', 'home.png']);
});

it('keeps the errors of the page, with where they happened', async () => {
  const { app, pages } = newApp();
  await app.open();

  pages[0]?.emit('pageerror', new Error('no film'));
  pages[0]?.emit('console', { type: () => 'error', text: () => 'no picture' });
  pages[0]?.emit('console', { type: () => 'error', text: () => 'Failed to load resource' });
  pages[0]?.emit('console', { type: () => 'log', text: () => 'hello' });

  await expect(app.trouble()).resolves.toEqual(['On : no film', 'On : no picture']);
});

it('goes around in the released version, then opens the new one', async () => {
  const { app, went } = newApp();

  await app.update?.(async () => void went.push('goes around'));

  expect(went).toEqual(['http://localhost', 'goes around', 'closed', 'http://localhost']);
});

it('says that it is not open yet', () => {
  expect(() => newApp().app.page()).toThrow('Chrome is not open yet');
});
