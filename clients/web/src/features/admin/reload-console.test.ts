import { beforeEach, expect, it, vi } from 'vitest';
import { reloadConsole } from '#web/features/admin/reload-console';

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response('newest'));
});

it('reloads this server, even on a path that starts with two slashes', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', {
    origin: 'https://kroma.example',
    pathname: '//elsewhere.example/admin/updates',
    search: '?restart=true',
    assign,
  });

  await reloadConsole();

  expect(assign).toHaveBeenCalledWith('https://kroma.example//elsewhere.example/admin/updates');
});

it('forgets the build this browser kept, which the server just replaced', async () => {
  const forget = vi.fn(async () => true);
  vi.stubGlobal('caches', { delete: forget });
  vi.stubGlobal('location', { origin: 'https://kroma.example', pathname: '/', assign: vi.fn() });

  await reloadConsole();

  expect(forget).toHaveBeenCalledWith('kroma-shell');
});
