import { type Href, router } from 'expo-router';
import { useEffect } from 'react';
import { type FrameReport, lagLab } from '../../modules/lag-lab';

const SERVER = process.env.EXPO_PUBLIC_KROMA_SERVER ?? '';
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Plan {
  movies: string[];
  shows: string[];
  profile: boolean;
}

interface Scene {
  name: string;
  before?: () => Promise<unknown>;
  work: () => Promise<unknown>;
}

let started = false;

async function post(path: string, body: unknown): Promise<void> {
  await fetch(`${SERVER}/lab/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

function watchScript(): () => number[] {
  const gaps: number[] = [];
  let last = performance.now();
  let live = true;
  const step = () => {
    const now = performance.now();
    gaps.push(Math.round((now - last) * 10) / 10);
    last = now;
    if (live) {
      requestAnimationFrame(step);
    }
  };
  requestAnimationFrame(step);
  return () => {
    live = false;
    gaps.push(Math.round((performance.now() - last) * 10) / 10);
    return gaps;
  };
}

function summary(gaps: number[]) {
  const frame = 1000 / 60;
  return {
    frames: gaps.length,
    over25: gaps.filter((gap) => gap > 25).length,
    over50: gaps.filter((gap) => gap > 50).length,
    over100: gaps.filter((gap) => gap > 100).length,
    longest: Math.max(0, ...gaps),
    lost: Math.round(gaps.reduce((sum, gap) => sum + Math.max(0, gap - frame), 0)),
  };
}

function longFrames(gaps: number[]) {
  let at = 0;
  const long: string[] = [];
  for (const gap of gaps) {
    at += gap;
    if (gap > 40) {
      long.push(`${Math.round(at - gap)}+${Math.round(gap)}`);
    }
  }
  return long;
}

function reported(name: string, script: number[], report: FrameReport, note: unknown) {
  return {
    name,
    wall: report.wall,
    ui: summary(report.gaps),
    js: summary(script),
    longGaps: longFrames(script),
    uiGaps: longFrames(report.gaps),
    threads: report.threads,
    memory: report.memory,
    note,
  };
}

async function measure(lab: NonNullable<typeof lagLab>, scene: Scene) {
  await scene.before?.();
  const script = watchScript();
  await lab.start();
  const note = await scene.work();
  const report = await lab.stop();
  const gaps = script();
  await post('result', reported(scene.name, gaps, report, note));
}

const go = (href: string) => router.navigate(href as Href);

function scenes(lab: NonNullable<typeof lagLab>, plan: Plan): Scene[] {
  const title = (at: number) => `/item/${plan.movies[at]}`;
  const open = (at: number): Scene => ({
    name: `title-${at}`,
    before: async () => (go('/films'), wait(3000)),
    work: async () => {
      router.push(title(at) as Href);
      await wait(2500);
      router.back();
      await wait(1500);
    },
  });
  return [
    { name: 'films-open', work: async () => (go('/films'), wait(3000)) },
    open(40),
    open(41),
    open(42),
    open(43),
    {
      name: 'title-scroll',
      before: async () => (router.push(title(45) as Href), wait(4000)),
      work: () => lab.scroll('y', 700, 3000),
    },
    {
      name: 'films-scroll',
      before: async () => (go('/films'), wait(4000)),
      work: () => lab.scroll('y', 1800, 6000),
    },
  ];
}

async function pictures(plan: Plan): Promise<void> {
  const pages = { films: '/films', title: `/item/${plan.movies[44]}` };
  for (const [name, href] of Object.entries(pages)) {
    go(href);
    await wait(5000);
    await lagLab?.scroll('y', 300, 1500);
    await wait(1500);
    await post(`shot/${name}`, {});
    await wait(1000);
  }
}

async function run(): Promise<void> {
  const lab = lagLab;
  if (!lab) {
    return;
  }
  const script = watchScript();
  await lab.start();
  const plan: Plan = await fetch(`${SERVER}/lab/plan`).then((answer) => answer.json());
  await wait(9000);
  const boot = await lab.stop();
  await post('result', reported('start', script(), boot, { views: await lab.views() }));
  await wait(6000);
  if (plan.profile) {
    void post('sample/titles', {});
    await wait(20000);
  }
  for (const scene of scenes(lab, plan)) {
    await measure(lab, scene);
  }
  if (plan.profile) {
    await pictures(plan);
  }
  await post('done', {});
}

export function LagLab() {
  useEffect(() => {
    if (!started) {
      started = true;
      void run().catch((error: unknown) => post('failed', { error: String(error) }));
    }
  }, []);
  return null;
}
