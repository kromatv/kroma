import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TrialApp } from '../apps/app';
import { momentIn } from './film-clock';
import { until } from './patience';

const STRIP_MS = 3000;
const LONGEST_MS = 40_000;
const BEHIND_S = 0.7;
const AHEAD_S = 1.5;
const MOST_LOST_S = 1.2;

interface Shot {
  readonly file: string;
  readonly at: number;
}

interface Moment {
  readonly film: number;
  readonly at: number;
}

/** What a film did once it was sent elsewhere, in seconds. */
export interface Landing {
  /** Where the film was when it was sent. Absent for a film just opened. */
  readonly from?: number;
  /** The first moment of the film seen there. */
  readonly at: number;
  /** How long after the press that was. */
  readonly after: number;
}

/** Takes picture after picture of a film that is sent elsewhere, to say when it came back. */
export class FilmStrip {
  private readonly folder = mkdtempSync(join(tmpdir(), 'kroma-trials-strip-'));

  constructor(private readonly app: TrialApp) {}

  /** Has `press` send the film on screen elsewhere, and waits until it goes on there. */
  async jump(press: () => Promise<void>): Promise<Landing> {
    const before = await this.now();
    const { at, after, pressed } = await this.follow(press, before);
    return { from: before.film + (pressed - before.at) / 1000, at, after };
  }

  /** Has `press` open a film, and waits until its picture moves. */
  open(press: () => Promise<void>): Promise<Landing> {
    return this.follow(press);
  }

  /** Throws the pictures away. */
  close(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }

  private async follow(press: () => Promise<void>, before?: Moment) {
    await press();
    const pressed = Date.now();
    const shots: Shot[] = [];
    const first = await until('the film at another moment', LONGEST_MS, async () => {
      shots.push(...(await this.strip()));
      return firstElsewhere(shots, before);
    }).catch((error: unknown) => {
      const last = shots.slice(-1).map(momentOf)[0]?.film;
      throw new Error(`${String(error)}. It was last at ${last ?? 'no'} seconds`);
    });
    const later = await this.now();
    const lost = (later.at - first.at) / 1000 - (later.film - first.film);
    if (Math.abs(lost) > MOST_LOST_S) {
      throw new Error(`once at ${first.film} s, the film lost ${lost.toFixed(1)} s`);
    }
    return { at: first.film, after: (first.at - pressed) / 1000, pressed };
  }

  private now(): Promise<Moment> {
    return until('the clock of the film', LONGEST_MS, async () => momentOf(await this.shoot()));
  }

  private async strip(untilMs = Date.now() + STRIP_MS): Promise<Shot[]> {
    const shot = await this.shoot();
    return shot.at > untilMs ? [shot] : [shot, ...(await this.strip(untilMs))];
  }

  private async shoot(): Promise<Shot> {
    const began = Date.now();
    const file = join(this.folder, `${began}.png`);
    await this.app.picture(file);
    return { file, at: (began + Date.now()) / 2 };
  }
}

function momentOf({ file, at }: Shot): Moment | undefined {
  const film = momentIn(file);
  return film === undefined ? undefined : { film, at };
}

function isElsewhere({ film, at }: Moment, before: Moment): boolean {
  const furthest = before.film + (at - before.at) / 1000;
  return film < before.film - BEHIND_S || film > furthest + AHEAD_S;
}

function firstElsewhere(shots: readonly Shot[], before?: Moment): Moment | undefined {
  if (shots.length === 0) {
    return undefined;
  }
  const middle = Math.floor(shots.length / 2);
  const [shot] = shots.slice(middle);
  const moment = shot && momentOf(shot);
  const isThere = moment !== undefined && (before === undefined || isElsewhere(moment, before));
  return isThere
    ? (firstElsewhere(shots.slice(0, middle), before) ?? moment)
    : firstElsewhere(shots.slice(middle + 1), before);
}
