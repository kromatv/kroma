import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startDevServer } from './dev-server';

const spawn = vi.hoisted(() => vi.fn());

vi.mock('node:child_process', () => ({ spawn }));

const child = () =>
  Object.assign(new EventEmitter(), {
    pid: 41,
    exitCode: null,
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
  });

let repo: string;

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'kroma-dev-server-'));
});

afterEach(() => rmSync(repo, { recursive: true }));

it('starts with nothing kept, answers with its address, and stops what it started', async () => {
  const kept = join(repo, 'clients/web/node_modules/.vite');
  mkdirSync(kept, { recursive: true });
  const vite = child();
  spawn.mockReturnValue(vite);
  const kill = vi.spyOn(process, 'kill').mockReturnValue(true);

  const starting = startDevServer(repo);
  vite.stdout.emit('data', '  Local:   ');
  vite.stdout.emit('data', 'http://localhost:3000/\n');
  const { address, close } = await starting;
  close();
  Object.assign(vite, { exitCode: 0 });
  close();

  expect(existsSync(kept)).toBe(false);
  expect(address).toBe('http://localhost:3000/');
  expect(kill.mock.calls).toEqual([[-41]]);
});

it('says what the server said when it stops before it is ready', async () => {
  const vite = child();
  spawn.mockReturnValue(vite);

  const starting = startDevServer(repo);
  vite.stderr.emit('data', 'no such config');
  vite.emit('exit', 1);

  await expect(starting).rejects.toThrow('the dev server stopped (1)\nno such config');
});
