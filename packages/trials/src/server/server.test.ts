import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { emptyFolder } from '../programs.fixture';
import { TrialServer } from './server';

function programSaying(name: string): string {
  const program = emptyFolder();
  mkdirSync(join(program, 'bin'));
  const lines = ['#!/bin/sh', `echo "${name} on $KROMA_PORT"`, 'exec sleep 60'];
  writeFileSync(join(program, 'bin', 'kroma-server'), lines.join('\n'), { mode: 0o755 });
  return program;
}

let data: string;
const place = (released?: string) => ({
  program: programSaying('new'),
  released,
  media: '/films',
  data,
  port: 4567,
});
const log = (folder: string) => readFileSync(join(folder, 'server.log'), 'utf8');
const updated = () => log(`${data}-updated`);

beforeEach(() => {
  data = join(emptyFolder(), 'data');
  vi.stubGlobal('fetch', async () => new Response('ok'));
});

it('starts on its data and stops', async () => {
  const server = new TrialServer(place());

  await server.start();
  await vi.waitFor(() => expect(log(data)).toBe('new on 4567\n'));
  await server.stop();

  expect(server.url).toBe('http://127.0.0.1:4567');
  expect(server.update).toBeUndefined();
});

it('goes around in the released version first, on data of their own', async () => {
  const server = new TrialServer(place(programSaying('old')));

  await server.start();
  await server.update?.(() => vi.waitFor(() => expect(updated()).toBe('old on 4567\n')));
  await vi.waitFor(() => expect(updated()).toBe('old on 4567\nnew on 4567\n'));
  await server.stop();
});
