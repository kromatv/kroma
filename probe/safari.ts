import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { packagesIn, unpackServer } from '../packages/trials/src/packages/packages';
import { PLAIN_FILM, TITLES } from '../packages/trials/src/server/library';
import { OWNER, signInOwner, titleId, untilLibraryIsRead } from '../packages/trials/src/server/owner';
import { TrialServer } from '../packages/trials/src/server/server';

mkdirSync('out', { recursive: true });
const packages = packagesIn(resolve('packages-under-trial'), resolve('released'));
const server = new TrialServer({ program: unpackServer(packages), media: resolve('library'), data: resolve('out/server'), port: 4040 });
await server.start();
const owner = await signInOwner(server.url);
await untilLibraryIsRead(owner, TITLES);
const began = Date.now();
const say = (words: string) => console.log(`PROBE ${((Date.now() - began) / 1000).toFixed(1)} ${words}`.slice(0, 260));
const driver = spawn('safaridriver', ['-p', '5555'], { stdio: 'inherit' });
await setTimeout(2000);
let session = '';
async function ask(method: string, path: string, body?: unknown): Promise<any> {
  const answer = await fetch(`http://127.0.0.1:5555${session}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(40_000) });
  const { value } = await answer.json();
  if (value?.error) throw new Error(`${path}: ${value.error} ${value.message}`);
  return value;
}
const tell = async (name: string, work: () => Promise<unknown>) => {
  try { say(`${name}: ok ${JSON.stringify((await work()) ?? '')}`); } catch (error) { say(`${name}: ${String(error).split('\n')[0]}`); }
};
const script = (words: string) => ask('POST', '/execute/sync', { script: words, args: [] });
const element = async (xpath: string) => Object.values(await ask('POST', '/element', { using: 'xpath', value: xpath }))[0] as string;
const says = () => script('return location.pathname + " worker:" + !!navigator.serviceWorker.controller + " " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 120)');
const picture = async (name: string) => writeFileSync(`out/${name}.png`, Buffer.from(await ask('GET', '/screenshot'), 'base64'));
try {
  const made = await ask('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } });
  say(JSON.stringify(made.capabilities));
  session = `/session/${made.sessionId}`;
  await ask('POST', '/window/rect', { x: 0, y: 0, width: 1400, height: 900 });
  await tell('open', () => ask('POST', '/url', { url: server.url }));
  for (let turn = 0; turn < 60 && !(await script('return !!document.querySelector("input[type=password]")')); turn++) await setTimeout(500);
  await tell('first', says);
  await tell('name', async () => ask('POST', `/element/${await element('(//input)[1]')}/value`, { text: OWNER.username }));
  await tell('password', async () => ask('POST', `/element/${await element('//input[@type="password"]')}/value`, { text: OWNER.password }));
  await picture('filled');
  await tell('sign in', async () => ask('POST', `/element/${await element('//*[@role="button" or self::button][normalize-space(.)="Sign in"]')}/click`, {}));
  for (const at of [1, 2, 3, 4, 5]) { await setTimeout(2000); await tell(`after ${at * 2} s`, says); }
  await picture('home');
  for (const path of ['/movies', '/', '/about']) {
    await tell(`go ${path}`, () => ask('POST', '/url', { url: server.url + path }));
    await setTimeout(2500);
    await tell(`${path}`, says);
  }
  const film = await titleId(owner, PLAIN_FILM.name);
  await tell('film', () => ask('POST', '/url', { url: `${server.url}/watch/${film}` }));
  for (const at of [1, 2, 3]) { await setTimeout(4000); await tell(`film ${at}`, () => script('const v = document.querySelector("video"); return location.pathname + " " + (v ? [v.currentTime, v.paused, v.readyState, v.error && v.error.code, v.videoWidth].join(",") : "no video")')); }
  await picture('film');
} finally {
  await ask('DELETE', '').catch(() => undefined);
  driver.kill();
  await server.stop();
}
process.exit(0);
