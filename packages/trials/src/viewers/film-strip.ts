import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import type { TrialApp } from '../apps/app';
import { momentIn } from './film-clock';
import { until } from './patience';

const STRIP_MS = 3000;
const LONGEST_MS = 40_000;
const BEHIND_S = 0.7;
const AHEAD_S = 0.7;
const FALLEN_S = 5;
const MOVED_S = 1;
const STAYED_MS = 1000;
const READ_BACK = 3;
const READ_FIRST = 8;
const ASKED_EVERY_MS = 50;

interface Shot {
  readonly read: () => number | undefined;
  readonly at: number;
}

interface Moment {
  readonly film: number;
  readonly at: number;
}

/** How a film that is sent elsewhere is known to be there. */
interface Sent {
  readonly isElsewhere: (moment: Moment) => boolean;
  readonly isThere: (first: Moment, last: Moment) => boolean;
  /** Whether the film was there already at a moment before the last one. */
  readonly isSameStretch: (moment: Moment, last: Moment) => boolean;
}

/** What a film did once it was sent elsewhere, in seconds. */
export interface Landing {
  /** Where the film was when it was sent. Absent for a film just opened. */
  readonly from?: number;
  /** The first moment of the film seen there. */
  readonly at: number;
  /** How long after the press that was. */
  readonly after: number;
  /** How much less than the clock the film moved from there on. */
  readonly lost: number;
}

/** Takes picture after picture of a film that is sent elsewhere, to say when it came back. Where a film
 * cannot be seen, it goes by `told`, the second the app says it is at. */
export class FilmStrip {
  private readonly folder = mkdtempSync(join(tmpdir(), 'kroma-trials-strip-'));

  constructor(
    private readonly app: TrialApp,
    private readonly told?: () => Promise<number | undefined>,
  ) {}

  /** Has `press` send the film on screen elsewhere, and waits until it goes on there. */
  async jump(press: () => Promise<void>): Promise<Landing> {
    const before = await this.now();
    const isElsewhere = (moment: Moment) => isAway(moment, before);
    const { pressed, ...landing } = await this.follow(press, { ...PLAYING, isElsewhere });
    return { ...landing, from: before.film + (pressed - before.at) / 1000 };
  }

  /** The same with a film that is paused, and stays so. */
  async jumpPaused(press: () => Promise<void>): Promise<Landing> {
    const before = await this.now();
    const isElsewhere = ({ film }: Moment) => Math.abs(film - before.film) > BEHIND_S;
    const landing = await this.follow(press, { ...PAUSED, isElsewhere });
    return { ...landing, from: before.film, lost: 0 };
  }

  /** Whether the film on screen stands still. */
  async isHeld(): Promise<boolean> {
    const before = await this.now();
    await setTimeout(STAYED_MS);
    return (await this.now()).film === before.film;
  }

  /** Has `press` open a film, and waits until its picture moves. */
  open(press: () => Promise<void>): Promise<Landing> {
    return this.follow(press, { ...PLAYING, isElsewhere: () => true });
  }

  /** Throws the pictures away. */
  close(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }

  private async follow(press: () => Promise<void>, sent: Sent) {
    await press();
    const pressed = Date.now();
    const shots: Shot[] = [];
    const [first, last] = await until('the film go on at another moment', LONGEST_MS, async () => {
      shots.push(...(await this.strip()));
      return lastStretch(shots, sent);
    }).catch((error: unknown) => {
      throw new Error(`${String(error)}. It was last at ${lastOf(shots)?.film ?? 'no'} seconds`);
    });
    const lost = (last.at - first.at) / 1000 - (last.film - first.film);
    return { at: first.film, after: (first.at - pressed) / 1000, lost, pressed };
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
    const read = await this.look(`${began}.png`);
    return { read, at: (began + Date.now()) / 2 };
  }

  private async look(name: string): Promise<Shot['read']> {
    if (this.told !== undefined && this.app.filmUnseen?.() !== undefined) {
      await setTimeout(ASKED_EVERY_MS);
      const film = await this.told();
      return () => film;
    }
    const file = join(this.folder, name);
    await this.app.picture(file);
    return () => momentIn(file);
  }
}

function momentOf({ read, at }: Shot): Moment | undefined {
  const film = read();
  return film === undefined ? undefined : { film, at };
}

function isAway({ film, at }: Moment, before: Moment): boolean {
  const furthest = before.film + (at - before.at) / 1000;
  return film < before.film - BEHIND_S || film > furthest + AHEAD_S || film < furthest - FALLEN_S;
}

function goesOn(first: Moment, last: Moment): boolean {
  return last.film - first.film >= MOVED_S;
}

function staysThere(first: Moment, last: Moment): boolean {
  return last.at - first.at >= STAYED_MS;
}

// A film that struggles falls behind the clock, and only a jump gets ahead of it.
function playedOn({ film, at }: Moment, last: Moment): boolean {
  return film <= last.film && film >= last.film - (last.at - at) / 1000 - MOVED_S;
}

function heldStill({ film }: Moment, last: Moment): boolean {
  return film === last.film;
}

const PLAYING = { isThere: goesOn, isSameStretch: playedOn };
const PAUSED = { isThere: staysThere, isSameStretch: heldStill };

// A card or the controls may cover a film that came back at once.
function seenAtOnce(shots: readonly Shot[], last: Moment, sent: Sent): Moment | undefined {
  for (const shot of shots.slice(0, READ_FIRST)) {
    const moment = momentOf(shot);
    if (moment !== undefined && sent.isSameStretch(moment, last)) {
      return moment;
    }
  }
  return undefined;
}

function firstOf(shots: readonly Shot[], last: Moment, sent: Sent): Moment {
  const middle = Math.floor(shots.length / 2);
  const [shot] = shots.slice(middle);
  if (shot === undefined) {
    return last;
  }
  const moment = momentOf(shot);
  return moment !== undefined && sent.isSameStretch(moment, last)
    ? firstOf(shots.slice(0, middle), moment, sent)
    : firstOf(shots.slice(middle + 1), last, sent);
}

function lastOf(shots: readonly Shot[]): Moment | undefined {
  return shots.slice(-READ_BACK).reverse().map(momentOf).find(isMoment);
}

function isMoment(moment: Moment | undefined): moment is Moment {
  return moment !== undefined;
}

function lastStretch(shots: readonly Shot[], sent: Sent): [Moment, Moment] | undefined {
  const last = lastOf(shots);
  if (last === undefined || !sent.isElsewhere(last)) {
    return undefined;
  }
  const first = seenAtOnce(shots, last, sent) ?? firstOf(shots, last, sent);
  return sent.isThere(first, last) ? [first, last] : undefined;
}
