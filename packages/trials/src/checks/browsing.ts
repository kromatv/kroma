import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';
import { PLAIN_FILM, SERIES } from '../server/library';
import { titleId } from '../server/owner';
import { until } from '../viewers/patience';
import type { MenuPage } from '../viewers/viewer';
import type { Check } from './check';
import { openTitle } from './titles';

const PAGES: readonly MenuPage[] = ['Movies', 'Series', 'Genres', 'My list', 'Search'];
const BROKEN = /went wrong|could not be loaded|internal error|crash/i;
const PAGE_MS = 1200;
const MyList = z.array(z.string());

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
      await viewer.choose(/^Season 2/);
      await viewer.see(/S0?2E0?1/);
      return undefined;
    },
  },
  {
    id: 'my-list',
    run: async (viewer) => {
      const { owner } = viewer.house;
      await openTitle(viewer, PLAIN_FILM.name);
      await viewer.choose(/^Add to my list$/);
      await viewer.see(/^(In|Remove from) my list$/);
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
      for (const page of PAGES) {
        await viewer.open(page);
        await setTimeout(PAGE_MS);
        const texts = await viewer.texts();
        const broken = texts.find((text) => BROKEN.test(text));
        if (broken !== undefined || texts.length < 2) {
          throw new Error(`${page} says: ${broken ?? texts.join(' ')}`);
        }
      }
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
      await viewer.speak(/Français|French/);
      await viewer.see(/^(Accueil|Pour vous)$/);
      await viewer.speak(/العربية|Arab/);
      await viewer.see(/^(الرئيسية|لك)$/);
      await viewer.speak(/English/);
      await viewer.see(/^(Home|For you)$/);
      return undefined;
    },
  },
];
