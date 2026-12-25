import { type Href, router } from 'expo-router';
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

async function measure(scene: string, ms: number) {
  const from = performance.now();
  await wait(ms);
  await post('kromie', { scene, ...framesOver(from, performance.now()) });
}

async function play() {
  await wait(9000);
  lab.__patient = await fetch(`${SERVER}/lab/plan`)
    .then((answer) => answer.json())
    .then(({ patient }) => patient);
  opened = performance.now();
  go('/mylist');
  await wait(250);
  await shoot('1-just-opened');
  await wait(7000);
  await shoot('2-live');
  await measure('eats', 5000);
  for (const name of ['3-first-tap', '4-second-tap', '5-third-tap']) {
    lab.__greet?.();
    await wait(900);
    await shoot(name);
    await wait(3600);
  }
  go('/');
  await wait(2500);
  await measure('on another tab', 2000);
  go('/mylist');
  await wait(1500);
  await shoot('6-back');
  await measure('back', 2000);
  await post('kromie', { scene: 'notes', notes });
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
