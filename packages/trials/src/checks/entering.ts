import { setTimeout } from 'node:timers/promises';
import { inTurn } from '../in-turn';
import { switchTo } from './switches';
import type { Check } from './check';
import { AT_HOME } from './titles';

const OPENING_MS = 90_000;
const REFUSED = /invalid|incorrect|wrong/i;

const LONGEST_START_MS = 600_000;

/** Opening, signing in, and finding everything again. */
export const ENTERING: readonly Check[] = [
  {
    id: 'opens',
    needed: true,
    longestMs: LONGEST_START_MS,
    run: async (viewer) => {
      const asked = Date.now();
      await viewer.app.open();
      await viewer.arrive();
      return `${Math.round((Date.now() - asked) / 1000)} s to the first screen`;
    },
  },
  {
    id: 'wrong-password',
    suits: (viewer) => viewer.signInWrong !== undefined,
    run: async (viewer) => {
      const said = await viewer.signInWrong?.();
      if (said !== undefined && !REFUSED.test(said)) {
        throw new Error(`it says: ${said}`);
      }
      return said;
    },
  },
  {
    id: 'signs-in',
    needed: true,
    longestMs: LONGEST_START_MS,
    run: async (viewer) => {
      await switchTo(viewer.house, 'newLayouts', { to: 'everyone' });
      await viewer.signIn();
      await viewer.see(AT_HOME, OPENING_MS);
      await inTurn(Array.from({ length: 16 }), async (_, at) => {
        await viewer.app.picture(`${process.env.PROBE_PICTURES}/${String(at).padStart(2, '0')}.png`);
        await setTimeout(1500);
      });
      return undefined;
    },
  },
  {
    id: 'reopens',
    run: async (viewer) => {
      await viewer.app.reopen();
      await viewer.see(AT_HOME, OPENING_MS);
      return undefined;
    },
  },
  { id: 'version', run: (viewer) => viewer.version() },
];
