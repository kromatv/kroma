import { beforeEach, expect, it, vi } from 'vitest';

const { ran, downloads } = vi.hoisted(() => {
  const commands: string[] = [];
  const exitCodes: number[] = [];
  return { ran: commands, downloads: exitCodes };
});

vi.mock('bun', () => ({
  $: (parts: TemplateStringsArray, ...values: unknown[]) => {
    const command = String.raw({ raw: parts }, ...values);
    ran.push(command);
    const exitCode = command.includes('--download-only') ? (downloads.shift() ?? 0) : 0;
    return Object.assign(Promise.resolve({ exitCode }), {
      nothrow: () => Promise.resolve({ exitCode }),
    });
  },
}));

import { apt } from './tools';

const LEAVES = 'sudo sed -i /azure/d /etc/apt/apt-mirrors.txt';
const INSTALLS = 'sudo apt-get install -y --no-install-recommends ffmpeg';

beforeEach(() => {
  ran.length = 0;
  downloads.length = 0;
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

it('installs what it downloaded from the nearest mirror', async () => {
  await apt(['ffmpeg']);

  expect(ran).toHaveLength(3);
  expect(ran.at(-1)).toBe(INSTALLS);
});

it('downloads from another mirror when the nearest one is too slow', async () => {
  downloads.push(124);

  await apt(['ffmpeg']);

  expect(ran.filter((command) => command === LEAVES)).toHaveLength(1);
  expect(ran.at(-1)).toBe(INSTALLS);
});

it('gives up after its attempts and installs nothing', async () => {
  downloads.push(124, 124);

  await expect(apt(['ffmpeg'], 2)).rejects.toThrow('could not install ffmpeg after 2 attempts');
  expect(ran).not.toContain(INSTALLS);
});
