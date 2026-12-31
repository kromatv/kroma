import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyHome } from '../home.fixture';
import { emptyFolder } from '../programs.fixture';
import { run } from '../run';
import { SimulatedTv } from './simulated-tv';

vi.mock('../run', () => ({ run: vi.fn(() => '') }));

function asked(): string[] {
  return vi.mocked(run).mock.calls.map(([, args]) => args.slice(4, -2).join(' '));
}

let resources: string;

beforeEach(() => {
  vi.mocked(run).mockReset().mockReturnValue('');
  resources = emptyFolder();
  mkdirSync(join(resources, 'assets'));
  writeFileSync(join(resources, 'app.config'), '{}');
  writeFileSync(join(resources, 'index.tizen.hbc'), 'code');
});

it('puts the bundle of the package on a new television', async () => {
  await new SimulatedTv('tizen', { now: resources }).open();

  const app = join(await emptyHome(), 'rn-tizen-simulator', 'instances', 'trial-samsung', 'app');
  expect(existsSync(join(app, 'index.tizen.hbc'))).toBe(true);
  expect(asked()).toEqual([
    `run --no-logs --bundle ${join(resources, 'index.tizen.hbc')}`,
    'stop',
    'restart --no-logs',
  ]);
});

it('calls the play key by the name of the simulator', async () => {
  await new SimulatedTv('webos', { now: resources }).press('Enter', 'PlayPause');

  expect(asked()).toEqual(['key Enter', 'key Play']);
});

it('keeps the errors of the log and the crash', async () => {
  vi.mocked(run).mockImplementation((_program, args) =>
    args.includes('logs') ? 'hello\nTypeError: no film' : 'Crashed in Film.open\n',
  );

  await expect(new SimulatedTv('tizen', { now: resources }).trouble()).resolves.toEqual([
    'TypeError: no film',
    'Crashed in Film.open',
  ]);
});

it('says nothing of a television that is well', async () => {
  vi.mocked(run).mockReturnValue('The app has not crashed');

  await expect(new SimulatedTv('tizen', { now: resources }).trouble()).resolves.toEqual([]);
});
