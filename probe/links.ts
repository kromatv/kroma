import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { LINEUP } from '../packages/trials/src/apps/lineup';
import { run } from '../packages/trials/src/run';
import { packagesIn, unpackServer } from '../packages/trials/src/packages/packages';
import { TITLES } from '../packages/trials/src/server/library';
import { signInOwner, untilLibraryIsRead } from '../packages/trials/src/server/owner';
import { TrialServer } from '../packages/trials/src/server/server';
import type { PhoneViewer } from '../packages/trials/src/viewers/phone-viewer';

const out = resolve('out');
mkdirSync(out, { recursive: true });
const packages = packagesIn(resolve('packages-under-trial'), resolve('released'));
const server = new TrialServer({ program: unpackServer(packages), media: resolve('library'), data: resolve('out/server'), port: 4040 } as never);
await server.start();
const owner = await signInOwner(server.url);
await untilLibraryIsRead(owner, TITLES);
const viewer = LINEUP.get('android')!(packages, { server, owner }) as PhoneViewer;
const app = viewer.app;
const began = Date.now();
const say = (words: string) => console.log(`${((Date.now() - began) / 1000).toFixed(1)} ${words}`);
await app.open();
await viewer.arrive();
await viewer.signIn();
await viewer.see(/^For you$/, 60_000);
const adb = (...a: string[]) => run('adb', a);
adb('logcat', '-c');

async function follow(name: string, link: string) {
  say(`${name}: ${link}`);
  await app.follow(link);
  for (const at of [1, 2, 3, 4]) {
    await setTimeout(1500);
    await app.picture(`${out}/${name}-${at}.png`);
    const texts = [...new Set((await viewer.texts()).filter((t) => t !== 'false'))];
    say(`${name}-${at}: ${texts.slice(0, 8).join(' | ')}`);
  }
}
async function again(wait: number) {
  await app.reopen();
  await viewer.see(/^For you$/, 60_000);
  await setTimeout(wait);
}
await follow('0-signed-in', 'kroma://settings');
await again(0);
await follow('1-at-once', 'kroma://settings');
await follow('1-second', 'kroma://settings');
await again(20_000);
await follow('2-after-20s', 'kroma://settings');
await follow('2-second', 'kroma://settings');
await again(5000);
await follow('3-films', 'kroma://films');
adb('shell', 'am', 'force-stop', 'tv.kroma.app');
await follow('4-from-closed', 'kroma://settings');
writeFileSync(`${out}/logcat.txt`, adb('logcat', '-d'));
await viewer.app.close();
await server.stop();
process.exit(0);
