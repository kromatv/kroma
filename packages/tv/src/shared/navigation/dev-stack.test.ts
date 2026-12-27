// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { loadDevStack, useDevStackMirror } from '#tv/shared/navigation/dev-stack';
import { stackOf } from '#tv/shared/navigation/nav-stack';
import type { TvRoute } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';

const KEY = 'kroma:dev-nav';
const SCREENS = stubScreens();
const HOME: TvRoute = { name: 'home', params: undefined };

describe('the stack a development reload left behind', () => {
  it('comes back as it was', () => {
    const genre: TvRoute = { name: 'genre', params: { slug: 'drama' } };

    renderHook(() => useDevStackMirror(stackOf([HOME, genre])));

    expect(loadDevStack(SCREENS)).toEqual([{ name: 'home' }, genre]);
  });

  it('is nothing the first time', () => {
    expect(loadDevStack(SCREENS)).toBeNull();
  });

  it.each([
    ['is not JSON', '{'],
    ['is no list', '{"name":"home"}'],
    ['is empty', '[]'],
    ['holds a screen this build does not have', '[{"name":"home"},{"name":"gone"}]'],
    ['holds an entry with no name', '[{"params":{}}]'],
    ['holds an entry whose name is no text', '[{"name":4}]'],
    ['holds an entry that is no object', '["home"]'],
    ['holds a null entry', '[null]'],
    ['holds params that are no object', '[{"name":"home","params":3}]'],
  ])('is dropped whole when it %s', (_why, saved) => {
    sessionStorage.setItem(KEY, saved);

    expect(loadDevStack(SCREENS)).toBeNull();
  });

  it('is neither kept nor read back in production', async () => {
    vi.resetModules();
    vi.stubEnv('DEV', false);
    const live = await import('#tv/shared/navigation/dev-stack');
    sessionStorage.setItem(KEY, '[{"name":"home"}]');

    renderHook(() => live.useDevStackMirror(stackOf([])));

    expect(live.loadDevStack(SCREENS)).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBe('[{"name":"home"}]');
  });

  it('is given up quietly where nothing can be stored', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });

    renderHook(() => useDevStackMirror(stackOf([HOME])));

    expect(loadDevStack(SCREENS)).toBeNull();
  });
});
