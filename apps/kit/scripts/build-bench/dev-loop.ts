import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { oneByOne } from '../../src/bench/one-by-one';
import { median } from '../../src/bench/run';
import { openBrowser } from '../bench/surfaces';
import { startDevServer } from './dev-server';
import { type Edit, EDITS } from './edits';
import type { Run, Save } from './result';
import { thenUndo } from './then-undo';

const VALUES = [21, 22, 23, 24, 25];
const BUTTON = 'button';
const GIVES_UP = 15_000;
const STARTS_WITHIN = 180_000;
const SETTLES = 1000;
const NO_FORM =
  'the page shows no sign-in form: start a server with `bun run server`, or name one in KROMA_SERVER_URL';

async function timed(work: () => Promise<unknown>): Promise<number> {
  const start = performance.now();
  await work();
  return performance.now() - start;
}

const shows = (page: Page, { on, property }: Edit, wanted: string) =>
  page.waitForFunction(
    ([selector = '', name = '', value]) =>
      [...document.querySelectorAll(selector)].some(
        (element) =>
          getComputedStyle(element).getPropertyValue(name).trim().toLowerCase() === value,
      ),
    [on, property, wanted],
    { polling: 'raf', timeout: GIVES_UP },
  );

async function timesOf(page: Page, edit: Edit, write: (value: number) => void): Promise<Save> {
  let loads = 0;
  page.on('load', () => {
    loads += 1;
  });
  try {
    const took = await oneByOne(VALUES, async (value) => {
      const one = await timed(async () => {
        write(value);
        await shows(page, edit, edit.shown(value));
      });
      await page.waitForTimeout(SETTLES);
      return one;
    });
    return { what: edit.what, took: median(took), reloads: loads };
  } catch {
    return { what: edit.what, took: null, reloads: loads };
  } finally {
    page.removeAllListeners('load');
  }
}

async function save(page: Page, repo: string, edit: Edit): Promise<Save> {
  const file = join(repo, edit.file);
  const source = readFileSync(file, 'utf8');
  if (!source.includes(edit.from)) {
    throw new Error(`${edit.file} no longer says ${edit.from}: update build-bench/edits.ts`);
  }
  const write = (value: number) => writeFileSync(file, source.replace(edit.from, edit.to(value)));
  const saved = await thenUndo(
    () => timesOf(page, edit, write),
    () => writeFileSync(file, source),
  );
  await shows(page, edit, edit.before).catch(() => {});
  await page.waitForTimeout(SETTLES);
  return saved;
}

async function openForm(page: Page): Promise<void> {
  await page.click(`${BUTTON} >> nth=-1`);
  const form = await page.waitForSelector('form', { timeout: GIVES_UP }).catch(() => null);
  if (!form) {
    throw new Error(NO_FORM);
  }
}

/** Opens the web client of `repo` on its dev server, from a clean start, and
 *  saves a few of its files. */
export async function devLoop(repo: string): Promise<Pick<Run, 'first' | 'again' | 'saves'>> {
  const start = performance.now();
  const { address, close } = await startDevServer(repo);
  return thenUndo(async () => {
    const page = await (await openBrowser()).newPage();
    page.setDefaultTimeout(STARTS_WITHIN);
    await page.goto(address, { waitUntil: 'commit' });
    await page.waitForSelector(BUTTON);
    const first = performance.now() - start;
    await page.waitForTimeout(SETTLES);
    const again = await timed(async () => {
      await page.reload({ waitUntil: 'commit' });
      await page.waitForSelector(BUTTON);
    });
    await openForm(page);
    const saves = await oneByOne(EDITS, (edit) => save(page, repo, edit));
    await page.close();
    return { first, again, saves };
  }, close);
}
