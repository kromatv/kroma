import { afterEach, expect, it, vi } from 'vitest';
import { reloadConsole } from '#web/features/admin/reload-console';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('reloads this server, even on a path that starts with two slashes', () => {
  const assign = vi.fn();
  vi.stubGlobal('location', {
    origin: 'https://kroma.example',
    pathname: '//elsewhere.example/admin/updates',
    search: '?restart=true',
    assign,
  });

  reloadConsole();

  expect(assign).toHaveBeenCalledWith('https://kroma.example//elsewhere.example/admin/updates');
});
