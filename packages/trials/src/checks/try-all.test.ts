import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyFolder } from '../programs.fixture';
import { quickTime } from '../quick-time.fixture';
import { fakeHouse } from '../viewers/house.fixture';
import { FakePhone } from '../viewers/phone.fixture';
import { PhoneViewer } from '../viewers/phone-viewer';
import type { Check } from './check';
import { tryAll } from './try-all';

quickTime();

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
});

function trialOf(shown: string[] = ['Home']) {
  const app = new FakePhone(shown);
  return { app, trial: { viewer: new PhoneViewer(app, fakeHouse().house), folder: emptyFolder() } };
}

function failing(times: number, rest: Partial<Check> = {}): Check {
  let left = times;
  const run = async () => {
    left -= 1;
    if (left >= 0) {
      throw new Error('no film');
    }
    return 'after all';
  };
  return { id: 'plays', run, ...rest };
}

it('marks what passes, with a picture and what it says', async () => {
  const { app, trial } = trialOf();

  const [outcome] = await tryAll(trial, [failing(0)]);

  expect(outcome).toMatchObject({
    passed: true,
    note: 'after all',
    tries: 1,
    picture: 'plays.png',
  });
  expect(app.done).toEqual([`picture ${join(trial.folder, 'plays.png')}`]);
});

it('tries again from a fresh start what failed once', async () => {
  const { app, trial } = trialOf();

  const [outcome] = await tryAll(trial, [failing(1)]);

  expect(outcome).toMatchObject({ passed: true, tries: 2 });
  expect(app.done).toContain('reopen');
  expect(readFileSync(join(trial.folder, 'plays-failed-1.txt'), 'utf8')).toBe('Home');
});

it('does not try again what a second try would hide', async () => {
  const { trial } = trialOf();

  const [outcome] = await tryAll(trial, [failing(1, { id: 'log', once: true })]);

  expect(outcome).toMatchObject({ passed: false, note: 'no film', tries: 1 });
});

it('stops after a check the others need', async () => {
  const { app, trial } = trialOf(['Add a server']);

  const outcomes = await tryAll(trial, [failing(2, { id: 'opens', needed: true }), failing(0)]);

  expect(app.done).toContain('open');
  expect(outcomes.map(({ id, tries }) => [id, tries])).toEqual([
    ['opens', 2],
    ['plays', 0],
  ]);
});

it('goes on without the picture of a screen that gives none', async () => {
  const { app, trial } = trialOf();
  app.picture = () => Promise.reject(new Error('no screen'));
  app.things = () => Promise.reject(new Error('no screen'));

  const [outcome] = await tryAll(trial, [failing(2)]);

  expect(outcome).toMatchObject({ passed: false, picture: undefined });
  expect(readFileSync(join(trial.folder, 'plays-failed-1.txt'), 'utf8')).toBe(
    'Nothing could be read: no screen',
  );
});

it('keeps the marks on disk as it goes', async () => {
  const { trial } = trialOf();

  await tryAll(trial, [failing(0)]);

  const file = join(trial.folder, 'marks.json');
  expect(existsSync(file)).toBe(true);
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ app: 'Fake phone' });
});

it('goes on when the app never says that it is open again', async () => {
  vi.useFakeTimers();
  const { app, trial } = trialOf();
  app.things = () => new Promise(() => undefined);

  const all = tryAll(trial, [failing(2), failing(0, { id: 'pauses' })]);
  await vi.runAllTimersAsync();

  expect((await all).map(({ id, passed }) => [id, passed])).toEqual([
    ['plays', false],
    ['pauses', true],
  ]);
});
