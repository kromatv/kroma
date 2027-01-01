import { appendFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { inTurn } from '../in-turn';
import { PLAIN_FILM } from '../server/library';
import { untilItSays } from '../viewers/eyes';
import { untilFilmIsAt } from '../viewers/film-clock';
import { until } from '../viewers/patience';
import type { Sofa, Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { FILM, FILM_PAGE, frame, holdTitle, pauseAndGoOn, seekWithArrows } from './remote';
import { play } from './titles';

const OPENS_MS = 1000;
const LOOK_MS = 10_000;
const AFTER_SEARCH_MS = 600_000;

const WAYS_OUT = {
  Back: (viewer: Viewer) => viewer.back(),
  'a film': (viewer: Viewer, sofa: Sofa) => openFound(viewer, sofa),
  'the TV’s own home': (_viewer: Viewer, { more }: Sofa) => more.leaveAndReturn(),
};

async function findFilm(viewer: Viewer, { more }: Sofa): Promise<void> {
  await viewer.open('Search');
  await setTimeout(OPENS_MS);
  await more.type('pap');
  await viewer.see(FILM);
}

async function toFilms({ remote }: Sofa): Promise<void> {
  await remote.press('Down');
  const { label } = await frame(remote);
  if (!FILM.test(label)) {
    throw new Error(`down from the letters, the frame is on ${label}`);
  }
}

async function openFound(viewer: Viewer, sofa: Sofa): Promise<void> {
  await toFilms(sofa);
  await sofa.remote.press('Enter');
  await viewer.see(FILM_PAGE);
}

async function toLetters({ remote }: Sofa): Promise<void> {
  await remote.press('Up');
  await until('the frame back on the letters', LOOK_MS, async () =>
    (await remote.stops()).some(({ focused }) => focused) ? undefined : true,
  );
}

const PROBE = process.env.PROBE_OUT ?? '.';

function note(said: string): void {
  appendFileSync(`${PROBE}/steps.txt`, `${(Date.now() / 1000).toFixed(2)} ${said}\n`);
}

async function watch(viewer: Viewer, sofa: Sofa, ms: number): Promise<void> {
  const ends = Date.now() + ms;
  while (Date.now() < ends) {
    const held = (await sofa.remote.stops()).find(({ focused }) => focused);
    const texts = await viewer.texts();
    note(`  frame ${held?.label ?? '-'} | ${texts.slice(0, 7).join(' / ').slice(0, 160)}`);
    await setTimeout(250);
  }
}

async function press(viewer: Viewer, sofa: Sofa, key: 'Down' | 'Enter' | 'Back' | 'Up', ms: number) {
  note(`press ${key}`);
  await sofa.remote.press(key);
  await watch(viewer, sofa, ms);
}

/** What OK does in the results of the search, filmed. */
export const LETTERS: Check = {
  id: 'letters',
  suits: ({ sofa }) => sofa?.drawsLetters === true,
  longestMs: 600_000,
  run: async (viewer) => {
    const { sofa } = viewer;
    if (sofa === undefined) {
      return undefined;
    }
    process.env.SIMCTL_CHILD_DYLD_INSERT_LIBRARIES = process.env.PROBE_LIBRARY;
    process.env.SIMCTL_CHILD_PROBE_LOG = `${PROBE}/steps.txt`;
    for (const way of ['look', 'stay', 'root']) {
      process.env.SIMCTL_CHILD_PROBE_WAY = way;
      note(`WAY ${way}`);
      await viewer.app.reopen();
      await viewer.see(/^(For you|New movies)$/, 90_000);
      try {
        await viewer.open('Search');
        await watch(viewer, sofa, 2000);
        await press(viewer, sofa, 'Down', 2000);
        await viewer.app.picture(`${PROBE}/${way}-down.png`);
        await press(viewer, sofa, 'Enter', 4000);
        await viewer.app.picture(`${PROBE}/${way}-ok.png`);
      } catch (error) {
        note(`FAILED ${String(error)}`);
      }
    }
    return undefined;
  },
};

/** What the remote does after the search, whichever way it was left. */
export const AFTER_SEARCH: Check = {
  id: 'after-search',
  suits: ({ sofa }) => sofa?.drawsLetters === true,
  longestMs: AFTER_SEARCH_MS,
  run: async (viewer) => {
    const { sofa } = viewer;
    if (sofa === undefined) {
      return undefined;
    }
    await inTurn(Object.entries(WAYS_OUT), async ([name, leave]) => {
      try {
        await findFilm(viewer, sofa);
        await leave(viewer, sofa);
        await holdTitle(viewer, sofa);
        await play(viewer, PLAIN_FILM.name);
        await untilFilmIsAt(viewer, 0);
        await pauseAndGoOn(viewer, sofa);
        await seekWithArrows(viewer, sofa);
      } catch (error) {
        throw new Error(`after a search left by ${name}: ${String(error)}`, { cause: error });
      }
    });
    return Object.keys(WAYS_OUT).join(', ');
  },
};
