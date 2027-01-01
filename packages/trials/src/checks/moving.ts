import { setTimeout } from 'node:timers/promises';
import { LiveTranscode } from '@kromatv/client/admin';
import { z } from 'zod';
import { inTurn } from '../in-turn';
import type { CheckId } from '../list';
import { CONVERTED_FILM, FILM_SECONDS, SHARP_FILM } from '../server/library';
import { titleId } from '../server/owner';
import { FilmStrip, type Landing } from '../viewers/film-strip';
import { tryUpTo } from '../viewers/patience';
import type { Aim, Slide, Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { switchTo } from './switches';
import { openTitle, PLAY, play } from './titles';

const LONGEST_MS = 1_500_000;
const EARLIEST_S = 11;
const LATEST_S = 2.5;
const PAUSES = 3;
const MOST_LOST_S = 1.2;
const LEFT_AT_S = 404;
const SLOW_PAGE_MS = 6000;
const OWN_PLACE_MS = 16_000;
const Transcodes = z.object({ sessions: z.array(LiveTranscode) });
const Place = z.object({ positionMs: z.number() });

type Engine = 'ffmpeg' | 'kv1';

interface Going {
  readonly viewer: Viewer;
  readonly strip: FilmStrip;
}

function filmOf({ app }: Viewer): string {
  return (app.isComputer === true ? SHARP_FILM : CONVERTED_FILM).name;
}

interface Move {
  readonly name: string;
  readonly press: () => Promise<Aim>;
}

interface Step {
  readonly said: string;
  readonly isRight: boolean;
  readonly isSmooth: boolean;
  /** The film never came back, so there is nothing to move next. */
  readonly isStuck?: boolean;
}

function isNear({ at, after }: Landing, wanted: number): boolean {
  return at > wanted - EARLIEST_S && at < wanted + after + LATEST_S;
}

function stepOf(name: string, landing: Landing, wanted: number): Step {
  const { from = wanted, at, after, lost } = landing;
  const isSmooth = lost < MOST_LOST_S;
  const held = isSmooth ? '' : `, then held for ${lost.toFixed(1)} s`;
  const went = `from ${from.toFixed(1)} to ${at.toFixed(1)} for ${wanted.toFixed(1)}${held}`;
  const isRight = isNear(landing, wanted);
  const said = `${name}: ${after.toFixed(1)} s, ${went}`;
  return { said: isRight ? said : `WRONG ${said}`, isRight, isSmooth };
}

function wrong(name: string, error: unknown): Step {
  const said = error instanceof Error ? error.message : String(error);
  return { said: `WRONG ${name}: ${said}`, isRight: false, isSmooth: false, isStuck: true };
}

function tens(viewer: Viewer, times: number): Move {
  const way = times > 0 ? 'Forward' : 'Back';
  const press = async () => {
    await viewer.control(new RegExp(`^${way} 10 s$`), Math.abs(times));
    return { by: times * 10 };
  };
  return { name: `${way} ${Math.abs(times)}0 s`, press };
}

function slide(viewer: Viewer, [from, to]: readonly [number, number]): Move {
  const way: Slide = { from, to, of: FILM_SECONDS };
  return { name: `Seek bar to ${to} s`, press: () => viewer.slide(way) };
}

// A slow device says it is paused before its picture stands still.
async function pause({ viewer, strip }: Going): Promise<void> {
  await tryUpTo(PAUSES, async () => {
    await viewer.control(/^Pause$/).catch(() => undefined);
    return strip.isHeld();
  });
}

// On a slow device the film goes on while the button is looked for, by as much as a press moves it.
async function jump({ viewer, strip }: Going, press: () => Promise<void>): Promise<Landing> {
  if (viewer.app.isSlow !== true) {
    return strip.jump(press);
  }
  await pause({ viewer, strip });
  const landing = await strip.jumpPaused(press);
  await strip.open(() => viewer.control(/^Play$/));
  return landing;
}

function secondOf(aim: Aim, from: number): number {
  return 'to' in aim ? aim.to : from + aim.by;
}

async function make(going: Going, { name, press }: Move): Promise<Step> {
  try {
    let aim: Aim = { by: 0 };
    const landing = await jump(going, async () => {
      aim = await press();
    });
    const { from = 0 } = landing;
    return stepOf(name, landing, secondOf(aim, from));
  } catch (error) {
    return wrong(name, error);
  }
}

async function open({ viewer, strip }: Going): Promise<Step> {
  const { house } = viewer;
  const id = await titleId(house.owner, filmOf(viewer));
  await openTitle(viewer, filmOf(viewer));
  const place = await house.owner.ask(`/progress/${id}`, Place.nullable());
  const name = place === null ? 'Opened' : 'Resumed';
  await setTimeout(viewer.app.isSlow === true ? SLOW_PAGE_MS : 0);
  try {
    const { at, after, lost } = await strip.open(() => viewer.choose(PLAY));
    const playing = { at, after: after + Math.max(0, lost), lost: 0 };
    return stepOf(name, playing, (place?.positionMs ?? 0) / 1000);
  } catch (error) {
    return wrong(name, error);
  }
}

async function enginesOf(viewer: Viewer): Promise<readonly string[]> {
  const { sessions } = await viewer.house.owner.ask('/admin/transcodes', Transcodes);
  const mine = sessions.filter(({ title }) => title === filmOf(viewer));
  return [...new Set(mine.map(({ engine, audio }) => `${engine ?? 'ffmpeg'} (${audio})`))];
}

async function askForPicture(viewer: Viewer): Promise<void> {
  if (viewer.app.isComputer === true && (await enginesOf(viewer)).length === 0) {
    await viewer.set(/^Quality/, /^\d{3,4}p$/);
  }
}

// An app that plays the sound of this film by itself asks the server for it all the same in the
// second language of the film, or once its volume is evened out, which a television offers with KV1.
async function askForSound(viewer: Viewer, engine: Engine): Promise<void> {
  await play(viewer, filmOf(viewer));
  if (viewer.app.isSlow === true) {
    await viewer.control(/^Pause$/);
  }
  await viewer.track('sound', /^French/);
  if (engine === 'kv1') {
    await viewer.set(/^Audio filters/, /^Night mode/);
  }
  await openTitle(viewer, filmOf(viewer));
}

// Nothing of the film is left from an earlier visit, as on another day. A phone goes by the place it
// told itself for fifteen seconds.
async function leavePartway(viewer: Viewer): Promise<void> {
  const { house } = viewer;
  const id = await titleId(house.owner, filmOf(viewer));
  const body = { positionMs: LEFT_AT_S * 1000, durationMs: FILM_SECONDS * 1000 };
  await setTimeout(OWN_PLACE_MS);
  await house.owner.tell(`/progress/${id}`, { method: 'PUT', body });
  await house.server.stop();
  await house.server.start();
}

async function goAround(going: Going): Promise<readonly Step[]> {
  const { viewer } = going;
  const done: Step[] = [];
  const all = [
    'open',
    tens(viewer, -1),
    tens(viewer, 1),
    slide(viewer, [LEFT_AT_S, 120]),
    tens(viewer, 1),
    tens(viewer, 3),
    tens(viewer, -1),
    tens(viewer, -5),
    slide(viewer, [120, 480]),
    'open',
  ] as const;
  await inTurn(all, async (next) => {
    if (next === 'open') {
      done.push(await open(going));
    } else if (done.at(-1)?.isStuck !== true) {
      await askForPicture(viewer);
      done.push(await make(going, next));
    }
  });
  return done;
}

function stripOf(viewer: Viewer): FilmStrip {
  return new FilmStrip(viewer.app, async () => viewer.filmSecond?.());
}

function moving(id: CheckId, engine: Engine): Check {
  return {
    id,
    once: true,
    longestMs: LONGEST_MS,
    suits: ({ app }) => engine === 'kv1' || app.freezesAtJumps !== true,
    run: async (viewer) => {
      await switchTo(viewer.house, 'kv1', { to: engine === 'kv1' ? 'everyone' : 'nobody' });
      await (viewer.app.isComputer === true
        ? openTitle(viewer, filmOf(viewer))
        : askForSound(viewer, engine));
      await leavePartway(viewer);
      const strip = new FilmStrip(
        viewer.app,
        () => viewer.filmSecond?.() ?? Promise.resolve(undefined),
      );
      try {
        const steps = await goAround({ viewer, strip });
        const engines = (await enginesOf(viewer)).join(', ') || 'played as it is';
        const told = [engines, ...steps.map(({ said }) => said)].join('. ');
        const { isSlow = false } = viewer.app;
        if (steps.some(({ isRight, isSmooth }) => !isRight || !(isSmooth || isSlow))) {
          throw new Error(told);
        }
        return told;
      } finally {
        strip.close();
        await switchTo(viewer.house, 'kv1', { to: 'nobody' });
      }
    },
  };
}

/** Moves of every kind in a film the server repackages, each with the time its picture took. */
export const MOVING: readonly Check[] = [moving('moves', 'ffmpeg'), moving('moves-kv1', 'kv1')];
