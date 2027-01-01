import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { LINEUP } from './apps/lineup';
import { switchTo } from './checks/switches';
import { openTitle, PLAY } from './checks/titles';
import { packagesIn, unpackServer } from './packages/packages';
import { CONVERTED_FILM, FILM_SECONDS, TITLES } from './server/library';
import { signInOwner, titleId, untilLibraryIsRead } from './server/owner';
import { TrialServer } from './server/server';
const [name = 'safari', packs = 'packages-under-trial', library = 'library', rounds = '3'] = process.argv.slice(2);
const folder = resolve('trials', name);
mkdirSync(folder, { recursive: true });
const packages = packagesIn(resolve(packs), resolve('released'));
const server = new TrialServer({ program: unpackServer(packages), media: resolve(library), data: `${folder}/server`, port: 4040 });
await server.start();
const owner = await signInOwner(server.url);
await untilLibraryIsRead(owner, TITLES);
const viewer = LINEUP.get(name)?.(packages, { server, owner });
if (!viewer) throw new Error('no app');
const began = Date.now();
const say = (words: string) => process.stdout.write(`${((Date.now() - began) / 1000).toFixed(2)} ${words}\n`);
await viewer.app.open();
const page = (viewer.app as never as { page(): import('playwright').Page }).page();
await page.addInitScript(() => {
  const names = new WeakMap<object, number>();
  let last = 0;
  const nameOf = (v: object) => { const n = names.get(v) ?? (last += 1); names.set(v, n); return n; };
  const ranges = (r: TimeRanges) => Array.from({ length: r.length }, (_, i) => `${r.start(i).toFixed(1)}-${r.end(i).toFixed(1)}`).join(',');
  const state = (v: HTMLMediaElement) => `v${nameOf(v)} t=${v.currentTime.toFixed(2)} ${v.paused ? 'paused' : 'on'}${v.seeking ? ' seeking' : ''} ready=${v.readyState} net=${v.networkState} dur=${v.duration.toFixed(1)} buf=${ranges(v.buffered)} seekable=${ranges(v.seekable)}${v.error ? ` error=${v.error.code} ${v.error.message}` : ''}`;
  const tell = (w: string) => console.log(`PROBE ${w}`);
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    tell(`play() ${state(this)} active=${navigator.userActivation?.isActive}`);
    const answer = play.call(this);
    answer?.then(() => tell(`play() kept ${state(this)}`), (e: Error) => tell(`play() refused ${e.name} ${state(this)}`));
    return answer;
  };
  const pause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () { tell(`pause() ${state(this)}`); return pause.call(this); };
  const src = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  Object.defineProperty(HTMLMediaElement.prototype, 'src', { ...src, set(value: string) { tell(`src v${nameOf(this)} ${value.replace(/[?].*/, '')}`.slice(0, 200)); src?.set?.call(this, value); } });
  const time = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { ...time, set(value: number) { tell(`currentTime=${value.toFixed(2)} on ${state(this)}`); time?.set?.call(this, value); } });
  for (const kind of ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough', 'play', 'playing', 'pause', 'waiting', 'stalled', 'suspend', 'emptied', 'abort', 'error', 'ended', 'seeking', 'seeked']) {
    document.addEventListener(kind, (e) => { if (e.target instanceof HTMLMediaElement) tell(`${kind} ${state(e.target)}`); }, true);
  }
  setInterval(() => { for (const v of document.querySelectorAll('video')) tell(`. ${state(v)}`); }, 1000);
});
page.on('console', (m) => { const t = m.text(); if (t.startsWith('PROBE')) say(t.slice(6)); else say(`console ${t.slice(0, 200)}`); });
page.on('request', (r) => { if (/hls|master|m3u8/.test(r.url())) say(`asks ${r.method()} ${new URL(r.url()).pathname.slice(-60)}`); });
await page.reload();
await viewer.arrive();
await viewer.signIn();
await viewer.see(/^(Home|For you)$/);
const id = await titleId(owner, CONVERTED_FILM.name);
for (const kv1 of ['everyone', 'nobody'] as const) {
  await switchTo({ server, owner } as never, 'kv1', { to: kv1 });
  for (let round = 0; round < Number(rounds); round += 1) {
    say(`=== kv1 for ${kv1}, round ${round}`);
    await owner.tell(`/progress/${id}`, { method: 'PUT', body: { positionMs: 404_000, durationMs: FILM_SECONDS * 1000 } });
    await openTitle(viewer, CONVERTED_FILM.name);
    await viewer.choose(PLAY);
    await wait(6000);
    say('--- Back 10 s');
    await viewer.control(/^Back 10 s$/);
    await wait(15_000);
    await viewer.app.picture(`${folder}/${kv1}-${round}-back.png`);
    say('--- bar to 120');
    await viewer.slide({ from: 400, to: 120, of: 600 });
    await wait(15_000);
    await viewer.app.picture(`${folder}/${kv1}-${round}-bar.png`);
    await viewer.back();
    await wait(1500);
  }
}
await viewer.app.close();
await server.stop();
process.exit(0);
