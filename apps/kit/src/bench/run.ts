import { oneByOne } from './one-by-one';
import type { BenchReport, SceneCost } from './report';
import type { Scene } from './scenes';
import { Yardstick } from './yardstick';

type Cost = Omit<SceneCost, 'id'>;

/** What the page draws for one measurement, and whom it tells how that went. */
export interface Draw {
  readonly scene: Scene;
  readonly copies: number;
  readonly turn: number;
  /** React starts on it. */
  readonly begin: () => void;
  /** Its last effect has seen the finished tree. */
  readonly settle: () => void;
  readonly fail: (error: unknown) => void;
}

export interface Bench {
  readonly draw: (draw: Draw) => void;
  /** Lays the page out now, on a target that would otherwise do it later. */
  readonly layOut: () => void;
}

const ROUNDS = 5;

/** Enough of a small component for the clock to read, and the same number for
 *  every one, since the first copy costs more than the next. */
const COPIES = 4;

/** Takes the place of a scene, so the next one appears on an empty page. */
const BLANK: Scene = { id: '', render: () => null };

/** How long `wanted` took to draw and to lay out, in milliseconds. */
async function timed(bench: Bench, wanted: Pick<Draw, 'scene' | 'copies' | 'turn'>) {
  let started = 0;
  const begin = () => {
    started = performance.now();
  };
  return new Promise<number>((resolve, fail) => {
    const settle = () => {
      bench.layOut();
      resolve(performance.now() - started);
    };
    bench.draw({ ...wanted, begin, settle, fail });
  });
}

const clear = (bench: Bench) => timed(bench, { scene: BLANK, copies: 1, turn: 0 });

async function once(bench: Bench, scene: Scene, copies: number): Promise<Cost> {
  const mount = await timed(bench, { scene, copies, turn: 0 });
  const update = await timed(bench, { scene, copies, turn: 1 });
  await clear(bench);
  return { mount, update };
}

/** The middle one of `values`, which one slow run does not move. */
export const median = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

async function costOf(bench: Bench, scene: Scene, yardstick: Yardstick): Promise<SceneCost> {
  globalThis.gc?.();
  await once(bench, scene, 1);
  await once(bench, scene, COPIES);
  const rounds = await oneByOne(Array.from({ length: ROUNDS }), async (): Promise<Cost> => {
    const before = yardstick.now();
    const { mount, update } = await once(bench, scene, COPIES);
    const speed = ((before + yardstick.now()) / 2) * COPIES;
    return { mount: mount / speed, update: update / speed };
  });
  return {
    id: scene.id,
    mount: median(rounds.map(({ mount }) => mount)),
    update: median(rounds.map(({ update }) => update)),
  };
}

/** Measures `scenes` one after the other. A scene that throws is left out and
 *  named, so one broken story never hides the others. */
export async function runBench(bench: Bench, scenes: readonly Scene[]): Promise<BenchReport> {
  const yardstick = new Yardstick().warmUp();
  const failed: Record<string, string> = {};
  const measured = await oneByOne(scenes, async (scene) => {
    try {
      return [await costOf(bench, scene, yardstick)];
    } catch (error) {
      failed[scene.id] = error instanceof Error ? error.message : String(error);
      await clear(bench);
      return [];
    }
  });
  return { yardstick: yardstick.fastest, scenes: measured.flat(), failed };
}
