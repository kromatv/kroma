import { setTimeout } from 'node:timers/promises';
import { SERIES } from '../server/library';
import { until } from '../viewers/patience';
import type { Viewer } from '../viewers/viewer';

const PLAYER_MS = 20_000;
const READING_MS = 1000;
/** What starts a film on its page, or goes on with it. */
export const PLAY = /^(Play|Resume)( S\d+E\d+| at [\d:]+)?$/;

/** What the first page says once signed in, whether its menu shows or is behind a button. */
export const AT_HOME = /^(Home|For you|Accueil|Pour vous|الرئيسية|لك)$/;

/** Opens the page of the film or series called `name` from the page of its kind. */
export async function openTitle(viewer: Viewer, name: string): Promise<void> {
  await viewer.open(name === SERIES.name ? 'Series' : 'Movies');
  await viewer.choose(new RegExp(`^${name}\\b`));
  await viewer.see(new RegExp(`^${name} is a test title`));
}

/** Opens the page of `name` and starts it, or goes on with it. */
export async function play(viewer: Viewer, name: string): Promise<void> {
  await openTitle(viewer, name);
  await setTimeout(READING_MS);
  await viewer.choose(PLAY);
  await until('the player', PLAYER_MS, async () => (await viewer.watching()) || undefined);
}
