import { setTimeout } from 'node:timers/promises';
import { FlagList } from '@kromatv/client/flags';
import { inTurn } from '../in-turn';
import { PLAIN_FILM } from '../server/library';
import { untilFilmIsAt } from '../viewers/film-clock';
import { until } from '../viewers/patience';
import type { Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { outOfPlace } from './places';
import { NEW_HOME, switchTo } from './switches';
import { SWIPES } from './swipes';
import { AT_HOME, openTitle, play } from './titles';

const UPDATED_MS = 90_000;
const SETTLES_MS = 1500;
const PAUSES = /^(Pause|Resume) the slideshow$/;

async function hasPause(viewer: Viewer): Promise<true | undefined> {
  const layout = await viewer.layout?.();
  return layout?.things.some(({ name }) => PAUSES.test(name)) || undefined;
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
      await until('the button that pauses the slideshow', 60_000, () => hasPause(viewer));
      await setTimeout(SETTLES_MS);
      const wrong = await viewer.layout?.().then(outOfPlace);
      await switchTo(viewer.house, NEW_HOME, { to: 'nobody' });
      if (wrong !== undefined && wrong.length > 0) {
        throw new Error(wrong.join('\n'));
      }
      return undefined;
    },
  },
  SWIPES,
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
        await (viewer.seeOlderHome?.(UPDATED_MS) ?? viewer.see(AT_HOME, UPDATED_MS));
      });
      await viewer.see(AT_HOME, UPDATED_MS);
      await play(viewer, PLAIN_FILM.name);
      const at = await untilFilmIsAt(viewer, 0);
      await untilFilmIsAt(viewer, at + 3);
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
