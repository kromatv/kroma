import { setTimeout } from 'node:timers/promises';
import { inTurn } from '../in-turn';
import { PLAIN_FILM } from '../server/library';
import { filmClock, untilFilmIsAt } from '../viewers/film-clock';
import { tryUpTo, until } from '../viewers/patience';
import type { Remote } from '../viewers/remote';
import type { Sofa, Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { switchTo } from './switches';
import { AT_HOME, play } from './titles';

/** The film of these checks on a page, and the words of its own page. */
export const FILM = new RegExp(`^${PLAIN_FILM.name}\\b`);
export const FILM_PAGE = new RegExp(`^${PLAIN_FILM.name} is a test title`);
const NEW_LOOK = 'newTv';
export const MENU = /^(Add to|Remove from|In) my list$/;
const REOPENS_MS = 60_000;
const LONGEST_ROW = 8;
const HELD_OK_MS = 900;
const HELD_ARROW_MS = 1500;
const SETTLES_MS = 1000;
const CONTROLS_HIDE_MS = 6000;
const FEWEST_TILES = 2;
const PAUSED_MS = 2500;
const SEEKS = 3;
const SEEK_S = 25;
const SEEK_MS = 15_000;
const MOST_BACKS = 3;

/** Whether a text on screen matches, right now. */
export const shows = async (viewer: Viewer, words: RegExp) =>
  (await viewer.texts()).some((text) => words.test(text));

/** What the frame is on, which must be somewhere. */
export async function frame(remote: Remote) {
  const held = (await remote.stops()).find(({ focused }) => focused);
  if (held === undefined) {
    throw new Error('the frame is nowhere on screen');
  }
  return held;
}

/** Goes to a film with the arrows and holds OK on it. */
export async function holdTitle(viewer: Viewer, sofa: Sofa): Promise<void> {
  await viewer.open('Movies');
  await sofa.remote.goTo(FILM);
  await holdHere(viewer, sofa);
}

/** Holds OK on the film in the frame, which opens its menu. */
export async function openMenu(viewer: Viewer, { more }: Sofa): Promise<void> {
  await more.hold('Enter', HELD_OK_MS);
  await viewer.see(MENU);
}

/** Holds OK on the film in the frame: its menu opens, and Back closes it. */
export async function holdHere(viewer: Viewer, sofa: Sofa): Promise<void> {
  await openMenu(viewer, sofa);
  await viewer.back();
  await until('the menu of the title gone', SETTLES_MS * 5, async () =>
    (await shows(viewer, MENU)) ? undefined : true,
  );
}

async function holdTitleInNewLook(viewer: Viewer, sofa: Sofa): Promise<void> {
  await inTurn([{ to: 'everyone' }, { to: 'nobody' }] as const, async (audience) => {
    await switchTo(viewer.house, NEW_LOOK, audience);
    await viewer.app.reopen();
    await viewer.see(AT_HOME, REOPENS_MS);
    if (audience.to === 'everyone') {
      await holdTitle(viewer, sofa);
    }
  });
}

async function runAlongRow({ remote, more }: Sofa): Promise<number> {
  await inTurn(Array.from({ length: LONGEST_ROW }), () => remote.press('Left'));
  const from = await frame(remote);
  await more.hold('Right', HELD_ARROW_MS);
  await setTimeout(SETTLES_MS);
  const to = await frame(remote);
  const tiles = Math.round((to.box.x - from.box.x) / from.box.width);
  if (tiles < FEWEST_TILES) {
    throw new Error(`an arrow held went from ${from.label} to ${to.label}`);
  }
  await setTimeout(SETTLES_MS);
  const later = await frame(remote);
  if (later.label !== to.label) {
    throw new Error(`let go on ${to.label}, the frame went on to ${later.label}`);
  }
  return tiles;
}

async function openAfterAVisit(viewer: Viewer, { remote, more }: Sofa): Promise<void> {
  await remote.goTo(FILM);
  await more.leaveAndReturn();
  await remote.press('Enter');
  await viewer.see(FILM_PAGE);
}

async function typeInSearch(viewer: Viewer, { more }: Sofa): Promise<void> {
  await viewer.open('Search');
  await setTimeout(SETTLES_MS);
  await more.type(PLAIN_FILM.name.slice(0, 3).toLowerCase());
  await viewer.see(FILM);
}

/** Pauses the film on screen with the key of the remote, then goes on with it. */
export async function pauseAndGoOn(viewer: Viewer, { remote }: Sofa): Promise<void> {
  await setTimeout(CONTROLS_HIDE_MS);
  await remote.press('PlayPause');
  await setTimeout(SETTLES_MS);
  const stopped = await untilFilmIsAt(viewer, 0);
  await setTimeout(PAUSED_MS);
  const later = await filmClock(viewer);
  if (later !== stopped) {
    throw new Error(`paused at ${stopped} s, and at ${later} s a moment later`);
  }
  await remote.press('PlayPause');
  await untilFilmIsAt(viewer, stopped + 2);
}

/** Goes forward in the film on screen with the arrows alone. */
export async function seekWithArrows(viewer: Viewer, { remote }: Sofa): Promise<string> {
  await setTimeout(CONTROLS_HIDE_MS);
  await remote.press('Right');
  await remote.goTo(/^Seek bar$/);
  const from = await untilFilmIsAt(viewer, 0);
  await inTurn(Array.from({ length: SEEKS }), () => remote.press('Right'));
  const at = await untilFilmIsAt(viewer, from + SEEK_S, SEEK_MS);
  return `from ${from} s to ${at} s with the arrows`;
}

async function startAgainAfterBack(viewer: Viewer, { remote }: Sofa): Promise<void> {
  const isLeft = await tryUpTo(MOST_BACKS, async () => {
    await remote.press('Back');
    return !(await viewer.watching());
  });
  if (!isLeft) {
    throw new Error('Back never left the film');
  }
  await remote.press('Enter');
  await until('the player', SEEK_MS, async () => (await viewer.watching()) || undefined);
}

/** What a remote does beside one press at a time, on the pages. */
export const REMOTE: Check = {
  id: 'remote',
  suits: ({ sofa }) => sofa !== undefined,
  run: async (viewer) => {
    const { sofa } = viewer;
    if (sofa === undefined) {
      return undefined;
    }
    await holdTitle(viewer, sofa);
    const tiles = await runAlongRow(sofa);
    await openAfterAVisit(viewer, sofa);
    await typeInSearch(viewer, sofa);
    await holdTitleInNewLook(viewer, sofa);
    return `a held arrow went ${tiles} titles far`;
  },
};

/** What a remote does in a film whose controls are hidden, and on the way out of it. */
export const FILM_REMOTE: Check = {
  id: 'film-remote',
  suits: ({ sofa }) => sofa !== undefined,
  run: async (viewer) => {
    const { sofa } = viewer;
    if (sofa === undefined) {
      return undefined;
    }
    await play(viewer, PLAIN_FILM.name);
    await untilFilmIsAt(viewer, 0);
    await pauseAndGoOn(viewer, sofa);
    const told = await seekWithArrows(viewer, sofa);
    await startAgainAfterBack(viewer, sofa);
    return told;
  },
};
