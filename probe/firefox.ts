import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { firefox } from '../packages/trials/node_modules/playwright';
import { packagesIn, unpackServer } from '../packages/trials/src/packages/packages';
import { TITLES } from '../packages/trials/src/server/library';
import { signInOwner, untilLibraryIsRead } from '../packages/trials/src/server/owner';
import { TrialServer } from '../packages/trials/src/server/server';

mkdirSync('out', { recursive: true });
const packages = packagesIn(resolve('packages-under-trial'), resolve('released'));
const server = new TrialServer({ program: unpackServer(packages), media: resolve('library'), data: resolve('out/server'), port: 4040 });
await server.start();
const owner = await signInOwner(server.url);
await untilLibraryIsRead(owner, TITLES);
const browser = await firefox.launch();
const say = (words: string) => console.log(words.split('\n').slice(0, 90).map((line) => `PROBE ${line}`).join('\n'));
for (const path of ['/', '/login', '/']) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as any).seen = seen;
    new MutationObserver((all) => {
      if (seen.length > 40) return;
      for (const one of all) {
        for (const node of one.addedNodes) seen.push(`+ ${one.target.nodeName} ${((node as Element).outerHTML ?? node.textContent ?? '').slice(0, 160)}`);
        for (const node of one.removedNodes) seen.push(`- ${one.target.nodeName} ${((node as Element).outerHTML ?? node.textContent ?? '').slice(0, 160)}`);
      }
    }).observe(document, { childList: true, subtree: true });
  });
  page.on('pageerror', (error) => say(`ERROR ${error.message}\n${error.stack ?? ''}`));
  page.on('console', (message) => message.type() === 'error' && say(`CONSOLE ${message.text().slice(0, 5000)}`));
  await page.goto(server.url + path);
  await setTimeout(5000);
  say(`--- ${path} is at ${page.url()}`);
  say(((await page.evaluate(() => (window as any).seen)) as string[]).slice(0, 5).join('\n'));
  await context.close();
}
await browser.close();
await server.stop();
process.exit(0);
