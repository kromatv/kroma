import { expect, it, vi } from 'vitest';
import type { TrialApp } from '../apps/app';
import { fakePictures } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { CONVERTED_FILM, FILM_SECONDS, SHARP_FILM } from '../server/library';
import { fakeHouse } from '../viewers/house.fixture';
import { FakePhone } from '../viewers/phone.fixture';
import { PhoneViewer } from '../viewers/phone-viewer';
import type { Aim, Slide, Viewer } from '../viewers/viewer';
import { MOVING } from './moving';

const SHOT_MS = 400;
const LEFT_AT_S = 404;

quickTime();

/** A film that goes `per` seconds further at each press of ten seconds. */
class Film {
  readonly chosen: string[] = [];
  private from = 0;
  private since = Date.now();
  private isPaused = false;

  constructor(private readonly per = 10) {}

  at(): number {
    return this.isPaused ? this.from : this.from + (Date.now() - this.since) / 1000;
  }

  open(second: number): void {
    this.isPaused = false;
    this.goTo(second);
  }

  goTo(second: number): void {
    this.from = second;
    this.since = Date.now();
  }

  press(name: RegExp, times = 1): void {
    if (/Pause|Play/.test(name.source)) {
      this.goTo(this.at());
      this.isPaused = name.test('Pause');
      this.chosen.push(name.source);
      return;
    }
    const way = name.test('Back 10 s') ? -1 : 1;
    this.goTo(this.at() + way * times * this.per);
  }
}

function clockOf(film: Film): string {
  const second = film.at();
  const minute = String(Math.floor(second / 60)).padStart(2, '0');
  return `00:${minute}:${(second % 60).toFixed(1).padStart(4, '0')}`;
}

function watching(film: Film, device: Partial<TrialApp> = {}): Viewer {
  const draw = fakePictures(() => clockOf(film));
  const picture = async (file: string) => {
    await draw(file);
    vi.setSystemTime(Date.now() + SHOT_MS);
  };
  const { house } = fakeHouse({
    '/movies': [CONVERTED_FILM, SHARP_FILM].map(({ name }) => ({ id: 'f1', title: name })),
    '/shows': [],
    '/progress/f1': { positionMs: LEFT_AT_S * 1000 },
    '/admin/transcodes': { sessions: [] },
  });
  const viewer = new PhoneViewer(new FakePhone([]), house);
  return Object.assign(viewer, {
    app: Object.assign(new FakePhone([]), { picture, ...device }),
    open: async () => undefined,
    see: async () => '',
    watching: async () => true,
    choose: async () => film.open(LEFT_AT_S),
    control: async (name: RegExp, times: number) => film.press(name, times),
    track: async (kind: string) => void film.chosen.push(kind),
    set: async (row: RegExp) => void film.chosen.push(row.source),
    slide: async ({ to, of }: Slide): Promise<Aim> => {
      film.goTo(to);
      return { to: (to * FILM_SECONDS) / of };
    },
  });
}

const moves = (viewer: Viewer) => MOVING.find(({ id }) => id === 'moves-kv1')?.run(viewer);

it('tells how long each move took and where the film landed', async () => {
  const film = new Film();

  const told = await moves(watching(film));

  expect(told).toContain('played as it is. Resumed: 0.2 s, from 404.0 to 404.0 for 404.0.');
  expect(told).toMatch(/Back 10 s: 0\.\d s, from \d+\.\d to \d+\.\d for \d+\.\d\./);
  expect(told).toMatch(/Seek bar to 480 s: 0\.\d s, from \d+\.\d to 480\.\d for 480\.0\./);
});

it('asks for the other sound and an even volume where the film would be played as it is', async () => {
  const film = new Film();

  await moves(watching(film));

  expect(film.chosen).toEqual(['sound', '^Audio filters']);
});

it('asks for a smaller picture alone on a computer', async () => {
  const film = new Film();

  await moves(watching(film, { isComputer: true }));

  expect(new Set(film.chosen)).toEqual(new Set(['^Quality']));
});

it('holds the film of a slow device still at each press', async () => {
  const film = new Film();

  const told = await moves(watching(film, { isSlow: true }));

  expect(film.chosen.slice(0, 5)).toEqual([
    '^Pause$',
    'sound',
    '^Audio filters',
    '^Pause$',
    '^Play$',
  ]);
  expect(told).toMatch(/Back 10 s: \d\.\d s, from (\d+)\.\d to \d+\.\d for \d+\.\d\./);
});

it('fails on a press that goes too far, and says by how much', async () => {
  await expect(moves(watching(new Film(25)))).rejects.toThrow(/WRONG Forward 10 s: 0\.\d s, from/);
});

it('moves no further in a film that never came back', async () => {
  const film = new Film(0);

  const told = moves(watching(film));

  await expect(told).rejects.toThrow(/WRONG Back 10 s: Error: never saw the film go on/);
  await expect(told).rejects.not.toThrow('Seek bar');
});
