import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';
import { inTurn } from '../in-turn';
import { PLAIN_FILM, SERIES } from '../server/library';
import { titleId } from '../server/owner';
import { until } from '../viewers/patience';
import type { MenuPage, Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { openTitle } from './titles';

const PAGES: readonly MenuPage[] = ['Movies', 'Series', 'Genres', 'My list', 'Search'];
const BROKEN = /went wrong|could not be loaded|internal error|crash/i;
const PAGE_MS = 1200;
const DRAWN_MS = 10_000;
const FEWEST_WORDS = 4;
const ADMIN_MS = 600_000;
const FEWEST_ADMIN_PAGES = 15;
const MyList = z.array(z.string());

async function mustBeWhole(viewer: Viewer, page: string, fewest = 1): Promise<void> {
  await setTimeout(PAGE_MS);
  const isDrawn = async () => (await viewer.texts()).length >= fewest || undefined;
  await until(`what ${page} says`, DRAWN_MS, isDrawn);
  const broken = (await viewer.texts()).find((text) => BROKEN.test(text));
  if (broken !== undefined) {
    throw new Error(`${page} says: ${broken}`);
  }
}

/** Home, the pages, a film, a series, the list, the search, the languages. */
export const BROWSING: readonly Check[] = [
  {
    id: 'home',
    run: async (viewer) => {
      await viewer.open('Home');
      await viewer.see(/^New movies$/);
      await viewer.see(/^(More info|Play)$/);
      return undefined;
    },
  },
  {
    id: 'film-page',
    run: async (viewer) => {
      await openTitle(viewer, PLAIN_FILM.name);
      await viewer.see(/2019 · 10min/);
      await viewer.see(/Somebody leaves, somebody stays/);
      await viewer.see(/Ada Marsh/);
      return undefined;
    },
  },
  {
    id: 'series-page',
    run: async (viewer) => {
      await openTitle(viewer, SERIES.name);
      await viewer.see(/2 seasons/);
      await viewer.season(2);
      await viewer.see(/S0?2E0?1|0 of 1 watched/);
      return undefined;
    },
  },
  {
    id: 'my-list',
    run: async (viewer) => {
      const { owner } = viewer.house;
      await openTitle(viewer, PLAIN_FILM.name);
      await viewer.keep();
      const id = await titleId(owner, PLAIN_FILM.name);
      await until('the film in the list the server keeps', 5000, async () =>
        (await owner.ask('/my-list', MyList)).find((kept) => kept === id),
      );
      await viewer.open('My list');
      await viewer.see(new RegExp(`^${PLAIN_FILM.name}`));
      return undefined;
    },
  },
  {
    id: 'pages',
    run: async (viewer) => {
      await inTurn(PAGES, async (page) => {
        await viewer.open(page);
        await mustBeWhole(viewer, page);
      });
      return PAGES.join(', ');
    },
  },
  {
    id: 'search',
    run: async (viewer) => {
      await viewer.open('Search');
      await viewer.search('pap');
      await viewer.see(new RegExp(`^${PLAIN_FILM.name}`));
      return undefined;
    },
  },
  {
    id: 'languages',
    run: async (viewer) => {
      await viewer.open('Home');
      try {
        await viewer.speak(/Français|French/);
        await viewer.see(/^(Accueil|Pour vous)$/);
        await viewer.speak(/العربية|Arab/);
        await viewer.see(/^(الرئيسية|لك)$/);
      } finally {
        await viewer.speak(/English/);
      }
      await viewer.see(/^(Home|For you)$/);
      return undefined;
    },
  },
  {
    id: 'administration',
    longestMs: ADMIN_MS,
    suits: ({ administration }) => administration !== undefined,
    run: async (viewer) => {
      const pages = (await viewer.administration?.pages()) ?? [];
      await inTurn(pages, async (page) => {
        await viewer.administration?.open(page);
        await mustBeWhole(viewer, page, FEWEST_WORDS);
      });
      if (pages.length < FEWEST_ADMIN_PAGES) {
        throw new Error(`only ${pages.length} pages: ${pages.join(', ')}`);
      }
      return `${pages.length} pages`;
    },
  },
];
