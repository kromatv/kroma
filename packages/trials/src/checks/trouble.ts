import { setTimeout } from 'node:timers/promises';
import { type FlagAudience, FlagList } from '@kromatv/client/flags';
import { inTurn } from '../in-turn';
import { PLAIN_FILM } from '../server/library';
import { untilFilmIsAt } from '../viewers/film-clock';
import { until } from '../viewers/patience';
import type { House } from '../viewers/viewer';
import type { Check } from './check';
import { outOfPlace } from './places';
import { AT_HOME, openTitle, play } from './titles';

const UPDATED_MS = 90_000;
const SETTLES_MS = 1500;
const NEW_HOME = 'newLayouts';
const PAUSES = /^(Pause|Resume) the slideshow$/;

async function switchTo({ owner }: House, key: string, audience: FlagAudience): Promise<void> {
  await owner.tell(`/admin/flags/${key}`, { method: 'PUT', body: audience });
}

/** The server gone and back, every new feature on, the update, and what the log holds. */
export const TROUBLE: readonly Check[] = [
  {
    id: 'server-away',
    run: async (viewer) => {
      await viewer.open('Home');
      await viewer.house.server.stop();
      await setTimeout(4000);
      await viewer.house.server.start();
      await viewer.see(AT_HOME, 60_000);
      await openTitle(viewer, PLAIN_FILM.name);
      return undefined;
    },
  },
  {
    id: 'slideshow',
    suits: (viewer) => viewer.layout !== undefined,
    run: async (viewer) => {
      await switchTo(viewer.house, NEW_HOME, { to: 'everyone' });
      await viewer.app.reopen();
      await viewer.see(PAUSES, 60_000);
      await until('a large title that ends below the line', 90_000, async () =>
        (await viewer.layout?.())?.things.find(
          ({ name, place }) =>
            /^(The Long Way Home|Salt and Honey|The Last Gallery)$/.test(name) &&
            place.height > 160 &&
            place.height < 420 &&
            place.x > 20 &&
            place.y > 700,
        ),
      );
      const wrong = await viewer.layout?.().then(outOfPlace);
      if (wrong !== undefined && wrong.length > 0) {
        throw new Error(wrong.join('\n'));
      }
      return undefined;
    },
  },
  {
    id: 'every-switch',
    run: async (viewer) => {
      const { app, house } = viewer;
      const { flags } = await house.owner.ask('/admin/flags', FlagList);
      await inTurn(flags, ({ key }) => switchTo(house, key, { to: 'everyone' }));
      await app.reopen();
      await viewer.see(AT_HOME, 60_000);
      await play(viewer, PLAIN_FILM.name);
      const at = await untilFilmIsAt(viewer, 0);
      await untilFilmIsAt(viewer, at + 3);
      await inTurn(flags, ({ key, audience }) => switchTo(house, key, audience));
      return flags.map(({ name }) => name).join(', ');
    },
  },
  {
    id: 'updates',
    longestMs: 600_000,
    suits: (viewer) => viewer.app.update !== undefined,
    run: async (viewer) => {
      await viewer.app.update?.(async () => {
        await viewer.arrive();
        await viewer.signIn();
        await viewer.see(AT_HOME, UPDATED_MS);
      });
      await viewer.see(AT_HOME, UPDATED_MS);
      return undefined;
    },
  },
  {
    id: 'log',
    once: true,
    run: async ({ app }) => {
      const trouble = await app.trouble();
      if (trouble.length > 0) {
        throw new Error(trouble.slice(0, 5).join('\n'));
      }
      return undefined;
    },
  },
];
