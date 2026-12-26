import { type Href, router } from 'expo-router';
import { createVideoPlayer } from 'expo-video';
import { useEffect } from 'react';

const SERVER = process.env.EXPO_PUBLIC_KROMA_SERVER ?? '';
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const lab: any = globalThis;
const go = (path: string) => router.navigate(path as Href);

async function post(path: string, body: unknown): Promise<void> {
  await fetch(`${SERVER}/lab/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

let started = false;
let opened = 0;
const frames: { at: number; ms: number; calls: number; triangles: number }[] = [];
const notes: unknown[] = [];

lab.__lab = (name: string, more: object) => {
  const note = { name, at: Math.round(performance.now() - opened), ...more };
  notes.push(note);
  void post('kromie', note);
};
lab.__frame = (ms: number, calls: number, triangles: number) => {
  frames.push({ at: performance.now(), ms, calls, triangles });
};

function framesOver(from: number, to: number) {
  const those = frames.filter(({ at }) => at >= from && at <= to);
  const costs = those.map(({ ms }) => ms).sort((a, b) => a - b);
  const gaps = those
    .slice(1)
    .map(({ at }, index) => at - (those[index]?.at ?? at))
    .sort((a, b) => a - b);
  const last = those.at(-1);
  return {
    count: those.length,
    perSecond: Math.round((1000 * those.length) / (to - from)),
    script: { middle: costs[Math.floor(costs.length / 2)], most: costs.at(-1) },
    gap: { middle: gaps[Math.floor(gaps.length / 2)], most: gaps.at(-1) },
    calls: last?.calls,
    triangles: last?.triangles,
  };
}

const shoot = (name: string) => post(`shot/${name}`, {});

async function until(is: () => boolean, ms: number) {
  const end = performance.now() + ms;
  while (!is() && performance.now() < end) {
    await wait(200);
  }
}

async function visit(path: string, name: string) {
  const plays = lab.__plays ?? 0;
  go(path);
  await wait(400);
  await shoot(`${name}-1-still`);
  await until(() => (lab.__plays ?? 0) > plays, 130_000);
  await post('kromie', { name, plays: lab.__plays, took: Math.round(performance.now() - opened) });
  await wait(2500);
  await shoot(`${name}-2-live`);
  lab.__greet?.();
  await wait(1500);
  await shoot(`${name}-3-greets`);
  await wait(1200);
  await shoot(`${name}-4-greets`);
  await wait(5000);
  await shoot(`${name}-5-alone`);
  router.back();
  await wait(1500);
}

async function fades() {
  const player = createVideoPlayer(null);
  let volumes = 0;
  let rates = 0;
  player.addListener('volumeChange', () => {
    volumes += 1;
  });
  player.addListener('playbackRateChange', () => {
    rates += 1;
  });
  player.volume = 0.6;
  player.volume = 0.4;
  await wait(1500);
  const afterVolume = volumes;
  const volume = player.volume;
  player.playbackRate = 1.02;
  player.playbackRate = 0.98;
  await wait(1500);
  await post('kromie', { name: 'fades', afterVolume, volume, rates, rate: player.playbackRate });
  player.release();
}

async function play() {
  await wait(9000);
  await fades();
  lab.__patient = await fetch(`${SERVER}/lab/plan`)
    .then((answer) => answer.json())
    .then(({ patient }) => patient);
  opened = performance.now();
  await visit('/downloads', 'downloads');
  await visit('/notifications', 'notifications');
  await post('done', {});
}

export function KromieLab() {
  useEffect(() => {
    if (!started) {
      started = true;
      void play();
    }
  }, []);
  return null;
}
