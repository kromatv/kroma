import { beforeEach, expect, it, vi } from 'vitest';

const { ran, updates, downloads, exitCodeOf } = vi.hoisted(() => {
  const commands: string[] = [];
  const updateCodes: number[] = [];
  const downloadCodes: number[] = [];
  const answer = (command: string): number => {
    if (command.includes('apt-get update')) {
      return updateCodes.shift() ?? 0;
    }
    return command.includes('--download-only') ? (downloadCodes.shift() ?? 0) : 0;
  };
  return { ran: commands, updates: updateCodes, downloads: downloadCodes, exitCodeOf: answer };
});

vi.mock('bun', () => ({
  $: (parts: TemplateStringsArray, ...values: unknown[]) => {
    const command = String.raw({ raw: parts }, ...values);
    ran.push(command);
    const exitCode = exitCodeOf(command);
    return Object.assign(Promise.resolve({ exitCode }), {
      nothrow: () => Promise.resolve({ exitCode }),
    });
  },
}));

import { apt } from './tools';

const UPDATES = 'sudo timeout --kill-after=5 40 apt-get update';
const DOWNLOADS =
  'sudo timeout --kill-after=5 90 apt-get install -y --download-only --no-install-recommends -o Acquire::Retries=3 ffmpeg';
const LEAVES = 'sudo sed -i /azure/d /etc/apt/apt-mirrors.txt';
const INSTALLS = 'sudo apt-get install -y --no-install-recommends ffmpeg';

beforeEach(() => {
  ran.length = 0;
  updates.length = 0;
  downloads.length = 0;
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

it('installs what it downloaded from the nearest mirror', async () => {
  await apt(['ffmpeg']);

  expect(ran).toEqual([UPDATES, DOWNLOADS, INSTALLS]);
});

it('downloads from another mirror when the nearest one is too slow', async () => {
  downloads.push(124);

  await apt(['ffmpeg']);

  expect(ran).toEqual([UPDATES, DOWNLOADS, LEAVES, UPDATES, DOWNLOADS, INSTALLS]);
});

it.each([124, 137])('leaves a mirror too slow for its lists at once, on exit %i', async (code) => {
  updates.push(code);

  await apt(['ffmpeg']);

  expect(ran).toEqual([UPDATES, LEAVES, UPDATES, DOWNLOADS, INSTALLS]);
});

it('downloads all the same when one source gives no list', async () => {
  updates.push(100);

  await apt(['ffmpeg']);

  expect(ran).toEqual([UPDATES, DOWNLOADS, INSTALLS]);
});

it('gives up after its attempts and installs nothing', async () => {
  downloads.push(100, 100);

  await expect(apt(['ffmpeg'], 2)).rejects.toThrow('could not install ffmpeg after 2 attempts');
  expect(ran).not.toContain(INSTALLS);
});
