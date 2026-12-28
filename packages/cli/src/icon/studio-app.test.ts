import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { manifestOf } from '../module-files.fixture';
import { readIconFile, writeIconFile } from './icon-file';
import { studioApp } from './studio-app';

const ORIGIN = 'http://localhost:4141';

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-studio-app-'));
});

const ask = (path: string, init?: RequestInit, description: string | null = 'Beside each film') =>
  studioApp({
    project: { dir, manifest: manifestOf({ description }) },
    server: 'http://nas.local:4040',
    tabler: async () => '{"outline":{}}',
    page: async (request) => new Response(new URL(request.url).pathname),
  }).fetch(new Request(path.startsWith('http') ? path : `${ORIGIN}${path}`, init));

const put = (body: unknown, type = 'application/json') =>
  ask('/api/icon', {
    method: 'PUT',
    headers: { 'content-type': type },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

it('hands the page the module and the icon it has', async () => {
  const before: unknown = await (await ask('/api/desk')).json();
  writeIconFile(dir, '<svg></svg>');
  const after: unknown = await (await ask('/api/desk')).json();

  expect(before).toEqual({
    id: 'tv.acme.notes',
    name: 'Notes',
    tagline: 'Beside each film',
    svg: null,
    server: 'http://nas.local:4040',
  });
  expect(after).toMatchObject({ svg: '<svg></svg>' });
});

it('leaves the line under the name empty for a module that does not describe itself', async () => {
  const answer = await ask('/api/desk', {}, null);

  expect(await answer.json()).toMatchObject({ name: 'Notes', tagline: '' });
});

it('writes the icon the page sends', async () => {
  const answer = await put({ svg: '<svg></svg>' });

  expect(answer.status).toBe(200);
  expect(await answer.json()).toEqual({ saved: true });
  expect(readIconFile(dir)).toBe('<svg></svg>');
});

it.each([
  ['words', { status: 400, error: 'not an icon' }],
  [{ svg: '' }, { status: 400, error: 'not an icon' }],
  [
    { svg: '<svg><script/></svg>' },
    { status: 422, error: 'the icon would hold a script or a picture from elsewhere' },
  ],
])('writes nothing for %j and says why', async (body, { status, error }) => {
  const answer = await put(body);

  expect(answer.status).toBe(status);
  expect(await answer.json()).toEqual({ error });
  expect(readIconFile(dir)).toBeNull();
});

it('takes only JSON, which no page of another site can send', async () => {
  const words = await put({ svg: '<svg></svg>' }, 'text/plain');
  const nothing = await ask('/api/icon', { method: 'PUT' });

  expect([words.status, nothing.status]).toEqual([415, 415]);
  expect(readIconFile(dir)).toBeNull();
});

it('takes no more than an icon could be', async () => {
  const answer = await put({ svg: 'x'.repeat(300 * 1024) });

  expect(answer.status).toBe(413);
});

it('answers no other host than this machine', async () => {
  const rebound = await ask('http://studio.example:4141/api/desk');
  const own = await ask('http://127.0.0.1:4141/api/desk');

  expect(rebound.status).toBe(403);
  expect(own.status).toBe(200);
});

it('serves the Tabler icons, and the page at every other address', async () => {
  const icons = await ask('/tabler.json');
  const page = await ask('/assets/index.js');

  expect(icons.headers.get('content-type')).toBe('application/json');
  expect(await icons.text()).toBe('{"outline":{}}');
  expect(await page.text()).toBe('/assets/index.js');
});
