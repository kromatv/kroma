import { LiveTranscode } from '@kromatv/client/admin';
import { z } from 'zod';
import { inTurn } from '../in-turn';
import type { CheckId } from '../list';
import { CONVERTED_FILM, FILM_SECONDS } from '../server/library';
import { titleId } from '../server/owner';
import { FilmStrip, type Landing } from '../viewers/film-strip';
import type { Slide, Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { switchTo } from './switches';
import { openTitle, PLAY } from './titles';

const LONGEST_MS = 900_000;
const EARLIEST_S = 11;
const LATEST_S = 2.5;
const SHORTEST_SLIDE_S = 40;
const LEFT_AT_S = 404;
const Transcodes = z.object({ sessions: z.array(LiveTranscode) });
const Place = z.object({ positionMs: z.number() });

interface Move {
  readonly name: string;
  readonly press: () => Promise<number | undefined>;
  /** How far it goes from where the film was, when that is what was asked. */
  readonly by?: number;
}

interface Step {
  readonly said: string;
  readonly isRight: boolean;
  /** The film never came back, so there is nothing to move next. */
  readonly isStuck?: boolean;
}

function isNear({ at, after }: Landing, wanted: number): boolean {
  return at > wanted - EARLIEST_S && at < wanted + after + LATEST_S;
}

function stepOf(name: string, landing: Landing, wanted?: number): Step {
  const { from = wanted ?? 0, at, after } = landing;
  const isRight =
    wanted === undefined ? Math.abs(at - from) > SHORTEST_SLIDE_S : isNear(landing, wanted);
  const asked = wanted === undefined ? '' : ` for ${wanted.toFixed(1)}`;
  const said = `${name}: ${after.toFixed(1)} s, from ${from.toFixed(1)} to ${at.toFixed(1)}${asked}`;
  return { said: isRight ? said : `WRONG ${said}`, isRight };
}

function wrong(name: string, error: unknown): Step {
  const said = error instanceof Error ? error.message : String(error);
  return { said: `WRONG ${name}: ${said}`, isRight: false, isStuck: true };
}

function tens(viewer: Viewer, times: number): Move {
  const way = times > 0 ? 'Forward' : 'Back';
  const press = async () => {
    await viewer.control(new RegExp(`^${way} 10 s$`), Math.abs(times));
    return undefined;
  };
  return { name: `${way} ${Math.abs(times)}0 s`, press, by: times * 10 };
}

function slide(viewer: Viewer, [from, to]: readonly [number, number]): Move {
  const way: Slide = { from, to, of: FILM_SECONDS };
  return { name: `Seek bar to ${to} s`, press: () => viewer.slide(way) };
}

async function make(strip: FilmStrip, { name, press, by }: Move): Promise<Step> {
  try {
    let asked: number | undefined;
    const landing = await strip.jump(async () => {
      asked = await press();
    });
    const { from = 0 } = landing;
    return stepOf(name, landing, by === undefined ? asked : from + by);
  } catch (error) {
    return wrong(name, error);
  }
}

async function open(viewer: Viewer, strip: FilmStrip): Promise<Step> {
  const { house } = viewer;
  const id = await titleId(house.owner, CONVERTED_FILM.name);
  await openTitle(viewer, CONVERTED_FILM.name);
  const place = await house.owner.ask(`/progress/${id}`, Place.nullable());
  const name = place === null ? 'Opened' : 'Resumed';
  try {
    const landing = await strip.open(() => viewer.choose(PLAY));
    return stepOf(name, landing, (place?.positionMs ?? 0) / 1000);
  } catch (error) {
    return wrong(name, error);
  }
}

async function enginesOf({ house }: Viewer): Promise<string> {
  const { sessions } = await house.owner.ask('/admin/transcodes', Transcodes);
  const mine = sessions.filter(({ title }) => title === CONVERTED_FILM.name);
  const names = mine.map(({ engine, audio }) => `${engine ?? 'ffmpeg'} (${audio})`);
  return [...new Set(names)].join(', ') || 'played as it is';
}

// Nothing of the film is left from an earlier visit, as on another day.
async function leavePartway({ house }: Viewer): Promise<void> {
  const id = await titleId(house.owner, CONVERTED_FILM.name);
  const body = { positionMs: LEFT_AT_S * 1000, durationMs: FILM_SECONDS * 1000 };
  await house.owner.tell(`/progress/${id}`, { method: 'PUT', body });
  await house.server.stop();
  await house.server.start();
}

async function goAround(viewer: Viewer, strip: FilmStrip): Promise<readonly Step[]> {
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
      done.push(await open(viewer, strip));
    } else if (done.at(-1)?.isStuck !== true) {
      done.push(await make(strip, next));
    }
  });
  return done;
}

function moving(id: CheckId, to: 'everyone' | 'nobody'): Check {
  return {
    id,
    once: true,
    longestMs: LONGEST_MS,
    run: async (viewer) => {
      await switchTo(viewer.house, 'kv1', { to });
      await leavePartway(viewer);
      const strip = new FilmStrip(viewer.app);
      try {
        const steps = await goAround(viewer, strip);
        const told = [await enginesOf(viewer), ...steps.map(({ said }) => said)].join('. ');
        if (steps.some(({ isRight }) => !isRight)) {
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
export const MOVING: readonly Check[] = [
  moving('moves', 'nobody'),
  moving('moves-kv1', 'everyone'),
];
