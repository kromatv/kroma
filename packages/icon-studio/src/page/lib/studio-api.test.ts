import { expect, it, vi } from 'vitest';
import { loadDesk, loadTabler, saveIcon } from './studio-api';

const answering = (answer: () => Promise<Response>) => {
  const fetched = vi.fn(answer);
  vi.stubGlobal('fetch', fetched);
  return fetched;
};

const DESK = { id: 'tv.acme.notes', name: 'Notes', tagline: '', svg: null, server: null };

it('reads the module the studio is open on', async () => {
  answering(async () => Response.json(DESK));

  expect(await loadDesk()).toEqual(DESK);
});

it('has neither module nor icons once the command has stopped', async () => {
  answering(() => Promise.reject(new TypeError('refused')));

  expect(await loadDesk()).toBeNull();
  expect(await loadTabler()).toEqual({ outline: {}, filled: {}, words: {} });
});

it('reads the Tabler icons', async () => {
  const icons = { outline: { bell: 'M1 1' }, filled: {}, words: {} };
  answering(async () => Response.json(icons));

  expect(await loadTabler()).toEqual(icons);
});

it('sends the icon as JSON', async () => {
  const fetched = answering(async () => Response.json({ saved: true }));

  expect(await saveIcon('<svg></svg>')).toBeNull();
  expect(fetched).toHaveBeenCalledWith('/api/icon', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: '{"svg":"<svg></svg>"}',
  });
});

it.each([
  [async () => Response.json({ error: 'over 64 KB' }, { status: 422 }), 'over 64 KB'],
  [async () => new Response('gone', { status: 502 }), 'run kroma icon again'],
  [() => Promise.reject(new TypeError('refused')), 'run kroma icon again'],
])('says why an icon was not saved', async (answer, why) => {
  answering(answer);

  expect(await saveIcon('<svg></svg>')).toContain(why);
});
