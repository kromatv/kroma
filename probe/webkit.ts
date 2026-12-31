import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { webkit } from '/home/runner/work/kroma/kroma/packages/trials/node_modules/playwright';
import { packagesIn, unpackServer } from '../packages/trials/src/packages/packages';
import { TITLES } from '../packages/trials/src/server/library';
import { OWNER, signInOwner, untilLibraryIsRead } from '../packages/trials/src/server/owner';
import { TrialServer } from '../packages/trials/src/server/server';

const packages = packagesIn(resolve('packages-under-trial'), resolve('released'));
const server = new TrialServer({ program: unpackServer(packages), media: resolve('library'), data: resolve('out/server'), port: 4040 });
await server.start();
const owner = await signInOwner(server.url);
await untilLibraryIsRead(owner, TITLES);
const began = Date.now();
const say = (words: string) => console.log(`PROBE ${((Date.now() - began) / 1000).toFixed(1)} ${words}`);
const tell = async (name: string, work: () => Promise<unknown>) => {
  try {
    say(`${name}: ok ${JSON.stringify((await Promise.race([work(), setTimeout(15_000).then(() => Promise.reject(new Error('15 s')))])) ?? '')}`.slice(0, 200));
  } catch (error) {
    say(`${name}: ${String(error).split('\n')[0]}`);
  }
};
for (const [name, options, way] of [
  ['as-it-is', {}, 'goto'],
  ['no-worker', { serviceWorkers: 'block' }, 'goto'],
  ['by-address', {}, 'assign'],
] as const) {
  const browser = await webkit.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  let page = await context.newPage();
  const go = async (path: string) => {
    if (way === 'goto') {
      await page.goto(server.url + path, { timeout: 12_000, waitUntil: 'domcontentloaded' });
    } else {
      await page.evaluate((to) => location.assign(to), server.url + path);
      await page.waitForURL(server.url + path, { timeout: 12_000, waitUntil: 'domcontentloaded' });
    }
  };
  await tell(`${name} open`, () => page.goto(server.url));
  await tell(`${name} sign in`, async () => {
    await page.getByRole('textbox', { name: 'Email or username' }).fill(OWNER.username);
    await page.getByRole('textbox', { name: 'Password' }).fill(OWNER.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByText('For you').first().waitFor({ timeout: 12_000 });
  });
  for (const path of ['/', '/movies', '/about', '/']) {
    await tell(`${name} ${path}`, () => go(path));
    await tell(`${name} ${path} says`, async () => (await page.evaluate(() => document.body.innerText)).slice(0, 80));
  }
  await tell(`${name} new tab`, async () => {
    await page.close();
    page = await context.newPage();
    await page.goto(server.url, { timeout: 12_000 });
  });
  await tell(`${name} new tab says`, async () => (await page.evaluate(() => document.body.innerText)).slice(0, 80));
  await tell(`${name} /movies again`, () => go('/movies'));
  await tell(`${name} close`, () => browser.close());
}
await server.stop();
process.exit(0);
