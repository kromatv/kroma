// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findMessages, getProjectIndex, serve } from './loaders.fixture';
import { useMessageHits, useMessageScope, useProjectIndex } from './use-palette-data.hook';
import type { MessageHit } from './views';

const page = vi.hoisted(() => ({ params: {} }));
vi.mock('#site/lib/loaders', () => import('./loaders.fixture'));
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useParams: () => page.params,
}));

const FRENCH = { project: 'acme/app', locale: 'fr' };
const HOME: MessageHit = { key: 'nav.home', file: 'nav', source: 'Home', text: 'Accueil' };

const settled = () => act(() => vi.advanceTimersByTimeAsync(200));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  serve({ hits: [HOME] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the projects of the command menu', () => {
  it('are none until they arrive', async () => {
    const project = { id: 'acme/app', languages: [] };
    getProjectIndex.mockResolvedValue([project]);

    const { result } = renderHook(() => useProjectIndex());
    const before = result.current;
    await settled();

    expect([before, result.current]).toEqual([[], [project]]);
  });

  it('stay none when they cannot be read', async () => {
    getProjectIndex.mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useProjectIndex());
    await settled();

    expect(result.current).toEqual([]);
  });
});

describe('the language whose messages are searched', () => {
  it.each([
    ['the one of the page', { owner: 'acme', repo: 'app', locale: 'fr' }, FRENCH],
    ['none on a page of the project', { owner: 'acme', repo: 'app' }, null],
    ['none outside a project', {}, null],
  ])('is %s', (_what, params, scope) => {
    page.params = params;

    expect(renderHook(() => useMessageScope()).result.current).toEqual(scope);
  });
});

describe('the messages that mention what is typed', () => {
  it('are asked for once typing stops', async () => {
    const typed = renderHook(({ query }) => useMessageHits(FRENCH, query), {
      initialProps: { query: 'ho' },
    });

    typed.rerender({ query: 'home' });
    await settled();

    expect(findMessages.mock.calls).toEqual([
      [{ data: { id: 'acme/app', locale: 'fr', query: 'home' } }],
    ]);
    expect(typed.result.current).toEqual([HOME]);
  });

  it.each([
    ['one letter', FRENCH, ' h '],
    ['a page in no language', null, 'home'],
  ])('are not looked for with %s', async (_what, scope, query) => {
    const { result } = renderHook(() => useMessageHits(scope, query));
    await settled();

    expect(findMessages).not.toHaveBeenCalled();
    expect(result.current).toEqual([]);
  });

  it('go away as soon as too little is typed', async () => {
    const typed = renderHook(({ query }) => useMessageHits(FRENCH, query), {
      initialProps: { query: 'home' },
    });
    await settled();

    typed.rerender({ query: 'h' });

    expect(typed.result.current).toEqual([]);
  });

  it('are none when the search fails', async () => {
    findMessages.mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useMessageHits(FRENCH, 'home'));
    await settled();

    expect(result.current).toEqual([]);
  });

  it('leave nothing waiting when the menu closes', () => {
    const { unmount } = renderHook(() => useMessageHits(FRENCH, 'home'));

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
