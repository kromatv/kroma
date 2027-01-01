import { setTimeout } from 'node:timers/promises';
import { HARD_FILM, PLAIN_FILM, SERIES } from '../server/library';
import { playing } from '../server/owner';
import { read, readFoot, untilItSays } from '../viewers/eyes';
import { filmClock, untilFilmIsAt } from '../viewers/film-clock';
import { until } from '../viewers/patience';
import type { Television } from '../apps/app';
import type { Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { openTitle, play } from './titles';

const PING_MS = 25_000;
const SUBTITLE = /bateau est \S+ \d+/;
const LATE_S = 12;
const FRENCH = /^(French|fra?)\b/;
const DOWNLOAD_MS = 90_000;

async function subtitleOn({ app }: Viewer): Promise<string | undefined> {
  const said = [await read(app), await readFoot(app)];
  return said.flatMap((words) => SUBTITLE.exec(words)?.[0] ?? [])[0];
}

async function inFilm(viewer: Viewer): Promise<number> {
  if (!(await viewer.watching())) {
    await play(viewer, PLAIN_FILM.name);
  }
  return untilFilmIsAt(viewer, 0);
}

/** Playing, pausing, jumping, subtitles, sound, coming back and the next episode. */
export const WATCHING: readonly Check[] = [
  {
    id: 'plays',
    run: async (viewer) => {
      if (process.env.WAY === 'released') {
        await setTimeout(3000);
        await (viewer.app as unknown as Television).press('Enter');
        await setTimeout(12_000);
        return 'the released version';
      }
      const asked = Date.now();
      await play(viewer, PLAIN_FILM.name);
      const first = await untilFilmIsAt(viewer, 0);
      const seconds = Math.round((Date.now() - asked) / 1000);
      await untilFilmIsAt(viewer, first + 3);
      const seen = await until('the film among what the server sees playing', PING_MS, async () =>
        (await playing(viewer.house.owner)).find(({ title }) => title === PLAIN_FILM.name),
      );
      const unseen = viewer.app.filmUnseen?.();
      const told = `${seconds} s from Home to the picture, ${seen.mode}, ${seen.videoLabel}`;
      return [told, unseen].filter(Boolean).join('. ');
    },
  },
  {
    id: 'pauses',
    run: async (viewer) => {
      await inFilm(viewer);
      await viewer.control(/^Pause$/);
      await setTimeout(1000);
      const stopped = await untilFilmIsAt(viewer, 0);
      await setTimeout(2500);
      const later = await filmClock(viewer);
      if (later !== stopped) {
        throw new Error(`paused at ${stopped} s, and at ${later} s a moment later`);
      }
      await viewer.control(/^Play$/);
      await untilFilmIsAt(viewer, stopped + 2);
      return undefined;
    },
  },
  {
    id: 'jumps',
    run: async (viewer) => {
      const from = await inFilm(viewer);
      await viewer.control(/^Forward 10 s$/, 10);
      const at = await untilFilmIsAt(viewer, from + 90);
      return `from ${from} s to ${at} s`;
    },
  },
  {
    id: 'subtitles',
    run: async (viewer) => {
      await inFilm(viewer);
      await viewer.track('subtitles', /^French/);
      let said = '';
      await until('a French subtitle of this moment of the film', 45_000, async () => {
        const line = await until('a French subtitle on the film', 30_000, () => subtitleOn(viewer));
        const at = await untilFilmIsAt(viewer, 0);
        said = `${line}, with the film at ${at} s`;
        return Math.abs(at - Number(line.split(' ').at(-1))) <= LATE_S || undefined;
      });
      return said;
    },
  },
  {
    id: 'sound',
    run: async (viewer) => {
      const { house } = viewer;
      await inFilm(viewer);
      await viewer.track('sound', /^French/);
      await until('French sound among what the server sees playing', PING_MS, async () =>
        (await playing(house.owner)).find(({ audioLabel }) => FRENCH.test(audioLabel)),
      );
      const at = await untilFilmIsAt(viewer, 0);
      await untilFilmIsAt(viewer, at + 2);
      return undefined;
    },
  },
  {
    id: 'window',
    suits: ({ app }) => app.shape !== undefined,
    run: async (viewer) => {
      const { app } = viewer;
      await inFilm(viewer);
      await app.shape?.('smaller');
      const small = await untilFilmIsAt(viewer, 0);
      await viewer.control(/^Subtitles$/);
      await app.picture('trials/windows/window-smaller.png');
      await viewer.back();
      await untilFilmIsAt(viewer, small + 3);
      await app.shape?.('whole');
      const whole = await untilFilmIsAt(viewer, small + 3);
      await untilFilmIsAt(viewer, whole + 3);
      return undefined;
    },
  },
  {
    id: 'resumes',
    run: async (viewer) => {
      const from = await inFilm(viewer);
      await viewer.control(/^Forward 10 s$/, 5);
      const left = await untilFilmIsAt(viewer, from + 40);
      await play(viewer, PLAIN_FILM.name);
      const at = await untilFilmIsAt(viewer, 1);
      if (Math.abs(at - left) > 25) {
        throw new Error(`left at ${left} s, it came back at ${at} s`);
      }
      return `left at ${left} s, back at ${at} s`;
    },
  },
  {
    id: 'panels',
    suits: ({ app }) => app.shape !== undefined,
    run: async (viewer) => {
      await inFilm(viewer);
      await viewer.control(/^Subtitles$/);
      const at = await untilFilmIsAt(viewer, 0);
      await untilItSays(viewer.app, /\bFrench\b/);
      await untilFilmIsAt(viewer, at + 3);
      return undefined;
    },
  },
  {
    id: 'next-episode',
    run: async (viewer) => {
      await play(viewer, SERIES.name);
      await untilFilmIsAt(viewer, 0);
      await viewer.control(/^Forward 10 s$/, 7);
      const next = await until('the second episode playing', 90_000, async () =>
        (await playing(viewer.house.owner)).find(({ episode }) => episode === 2),
      );
      await untilFilmIsAt(viewer, 1);
      return `S${next.season}E${next.episode}`;
    },
  },
  {
    id: 'hard-film',
    run: async (viewer) => {
      await play(viewer, HARD_FILM.name);
      const first = await untilFilmIsAt(viewer, 0);
      await untilFilmIsAt(viewer, first + 3);
      const seen = await until('the film among what the server sees playing', PING_MS, async () =>
        (await playing(viewer.house.owner)).find(({ title }) => title === HARD_FILM.name),
      );
      return `${seen.mode}, ${seen.videoLabel}, ${seen.audioLabel}`;
    },
  },
  {
    id: 'downloads',
    suits: (viewer) => viewer.openDownloads !== undefined,
    run: async (viewer) => {
      const { house } = viewer;
      await openTitle(viewer, PLAIN_FILM.name);
      await viewer.choose(/^Download$/);
      await viewer.see(/^Downloaded$/, DOWNLOAD_MS);
      await house.server.stop();
      try {
        await viewer.openDownloads?.();
        await viewer.choose(new RegExp(`^${PLAIN_FILM.name}`));
        const at = await untilFilmIsAt(viewer, 0);
        await untilFilmIsAt(viewer, at + 3);
      } finally {
        await house.server.start();
      }
      return undefined;
    },
  },
];
