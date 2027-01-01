import { setTimeout } from 'node:timers/promises';
import { inTurn } from '../in-turn';
import { PLAIN_FILM } from '../server/library';
import { isKept } from '../server/owner';
import { untilTopSays } from '../viewers/eyes';
import { untilFilmIsAt } from '../viewers/film-clock';
import { tryUpTo, until } from '../viewers/patience';
import type { Remote } from '../viewers/remote';
import { isOnScreen } from '../viewers/screen';
import type { Sofa, Viewer } from '../viewers/viewer';
import type { Check } from './check';
import {
  FILM,
  FILM_PAGE,
  frame,
  holdHere,
  holdTitle,
  MENU,
  openMenu,
  pauseAndGoOn,
  seekWithArrows,
  shows,
} from './remote';
import { play } from './titles';

const OPENS_MS = 1000;
const KEEPS_MS = 10_000;
const ROWS_TO_FILMS = 2;
const FOUND_MS = 2000;
const AFTER_SEARCH_MS = 600_000;
const OTHER_FILM = /^Copper Moon$/;
const FINDS_NOTHING = 'qqzzq';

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

/** Whether the frame is on the highest title of that name: the library comes before the titles to
 * discover, which may have the same. */
async function isOnFirst(remote: Remote, title: RegExp): Promise<boolean> {
  const named = (await remote.stops()).filter(({ label }) => title.test(label));
  const highest = Math.min(...named.map(({ box }) => box.y));
  return named.some(({ box, focused }) => focused && box.y === highest);
}

/** Goes down from the letters to the film found, past the searches made before. */
async function toFilms(viewer: Viewer, { remote }: Sofa): Promise<void> {
  await viewer.see(FILM);
  await setTimeout(FOUND_MS);
  const isReached = await tryUpTo(ROWS_TO_FILMS, async () => {
    await remote.press('Down');
    return isOnFirst(remote, FILM);
  });
  if (!isReached) {
    throw new Error(`down from the letters, the frame is on ${(await frame(remote)).label}`);
  }
}

async function openFound(viewer: Viewer, sofa: Sofa): Promise<void> {
  await toFilms(viewer, sofa);
  await sofa.remote.press('Enter');
  await viewer.see(FILM_PAGE);
}

/** Goes up until the television has the frame again, on its letters. */
async function upToLetters({ remote }: Sofa): Promise<void> {
  const isThere = await tryUpTo(ROWS_TO_FILMS + 1, async () => {
    await remote.press('Up');
    return !(await remote.stops()).some(({ focused }) => focused);
  });
  if (!isThere) {
    throw new Error(`up from the films, the frame is still on ${(await frame(remote)).label}`);
  }
}

/** Goes down to the films and up again, and presses OK, which writes the letter it lands on. */
async function backToLetters(viewer: Viewer, sofa: Sofa): Promise<void> {
  const { remote, more } = sofa;
  await toFilms(viewer, sofa);
  await upToLetters(sofa);
  await remote.press('Enter');
  await untilTopSays(viewer.app, /\bpaper ?b[a-z]\b/);
  await more.type('\b');
}

/** Takes the second row of the menu of the film in the frame, which keeps the film or lets it go. */
async function keepFromMenu(viewer: Viewer, sofa: Sofa): Promise<void> {
  const { owner } = viewer.house;
  const before = await isKept(owner, PLAIN_FILM.name);
  await openMenu(viewer, sofa);
  await sofa.remote.press('Down');
  const { label } = await frame(sofa.remote);
  if (!MENU.test(label)) {
    throw new Error(`down in the menu, the frame is on ${label}`);
  }
  await sofa.remote.press('Enter');
  await until('the list the server keeps to change', KEEPS_MS, async () =>
    (await isKept(owner, PLAIN_FILM.name)) === before ? undefined : true,
  );
}

/** What a person does with the letters a television draws itself. */
export const LETTERS: Check = {
  id: 'letters',
  suits: ({ sofa }) => sofa?.drawsLetters === true,
  run: async (viewer) => {
    const { sofa } = viewer;
    if (sofa === undefined) {
      return undefined;
    }
    await viewer.open('Search');
    await setTimeout(OPENS_MS);
    await sofa.more.type('papx\ber b');
    await untilTopSays(viewer.app, /\bpaper ?b\b/);
    await backToLetters(viewer, sofa);
    await sofa.more.type('oats');
    await untilTopSays(viewer.app, /\bpaper ?boats\b/);
    await toFilms(viewer, sofa);
    await keepFromMenu(viewer, sofa);
    await toFilms(viewer, sofa);
    await holdHere(viewer, sofa);
    await openFound(viewer, sofa);
    await viewer.back();
    await viewer.see(FILM);
    await sofa.more.type('map');
    await untilTopSays(viewer.app, /map\b/);
    return undefined;
  },
};

async function downTo({ remote }: Sofa, viewer: Viewer, title: RegExp): Promise<void> {
  await viewer.see(title);
  await setTimeout(FOUND_MS);
  await remote.press('Down');
}

/** Types what takes away the title the frame was on, goes down, and says where that leads. */
async function downAfterOtherLetters(viewer: Viewer, sofa: Sofa): Promise<string> {
  await sofa.more.type('\b\b\bcopper');
  await downTo(sofa, viewer, OTHER_FILM);
  const held = await frame(sofa.remote);
  if (!isOnScreen(held)) {
    throw new Error(`after other letters, the frame is on ${held.label}, which nobody can see`);
  }
  return held.label;
}

/** Types what finds nothing, takes it away again, and goes down. */
async function downAfterNothing(viewer: Viewer, sofa: Sofa): Promise<void> {
  const { remote, more } = sofa;
  await more.type(FINDS_NOTHING);
  await until('the films gone', KEEPS_MS, async () =>
    (await shows(viewer, OTHER_FILM)) ? undefined : true,
  );
  await more.type('\b'.repeat(FINDS_NOTHING.length));
  await downTo(sofa, viewer, OTHER_FILM);
  if (!(await isOnFirst(remote, OTHER_FILM))) {
    throw new Error(
      `after letters that find nothing, the frame is on ${(await frame(remote)).label}`,
    );
  }
}

/** Where the remote goes from the letters once other letters took away the title it was on. */
export const OTHER_LETTERS: Check = {
  id: 'other-letters',
  suits: ({ sofa }) => sofa?.drawsLetters === true,
  run: async (viewer) => {
    const { sofa } = viewer;
    if (sofa === undefined) {
      return undefined;
    }
    await findFilm(viewer, sofa);
    await toFilms(viewer, sofa);
    await upToLetters(sofa);
    const label = await downAfterOtherLetters(viewer, sofa);
    await upToLetters(sofa);
    await downAfterNothing(viewer, sofa);
    return `after other letters, on ${label}`;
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
