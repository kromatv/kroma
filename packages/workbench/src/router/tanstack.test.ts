// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const route = vi.hoisted<{ params: Record<string, unknown>; search: Record<string, unknown> }>(
  () => ({
    params: {},
    search: {},
  }),
);
const navigate = vi.hoisted(() => vi.fn());

vi.mock('@tanstack/react-router', () => ({
  useParams: () => route.params,
  useSearch: () => route.search,
  useNavigate: () => navigate,
}));

import { tanstackRouter } from './tanstack';

function at(params: Record<string, unknown> = {}, search: Record<string, unknown> = {}) {
  route.params = params;
  route.search = search;
  const useRoute = tanstackRouter();
  const { result } = renderHook(() => useRoute());
  return result;
}

function went() {
  const call = navigate.mock.calls[0]?.[0];
  if (!call) {
    throw new Error('the adapter never navigated');
  }
  return call as { to: string; params: Record<string, string>; replace: boolean };
}

beforeEach(() => {
  route.params = {};
  route.search = {};
  vi.clearAllMocks();
});

describe('what it does not do', () => {
  it('creates no router of its own', () => {
    const useRoute = tanstackRouter();
    expect(useRoute).toBeTypeOf('function');
    renderHook(() => useRoute());
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('reading the location', () => {
  it('reports the story from the path', () => {
    const [where] = at({ storyId: 'button' }).current;
    expect(where.story).toBe('button');
  });

  it('reports the default view when the segment is absent', () => {
    const [where] = at({ storyId: 'button' }).current;
    expect(where.view).toBeUndefined();
  });

  it('reads a view written with a dash, as a path spells it', () => {
    const [where] = at({ storyId: 'poster-card', view: 'scene-1' }).current;
    expect(where.view).toBe('scene:1');
  });

  it('reads a view written with a colon, as a review comment spells it', () => {
    const [where] = at({ storyId: 'poster-card', view: 'scene:1' }).current;
    expect(where.view).toBe('scene:1');
  });

  it('reads the matrix and demo tabs', () => {
    expect(at({ storyId: 'button', view: 'matrix' }).current[0].view).toBe('matrix');
    expect(at({ storyId: 'button', view: 'demo-0' }).current[0].view).toBe('demo:0');
  });

  it('ignores a view segment it does not recognise', () => {
    const [where] = at({ storyId: 'button', view: 'nonsense' }).current;
    expect(where.view).toBeUndefined();
  });

  it('reports no story when there is none in the path', () => {
    expect(at({}).current[0].story).toBeUndefined();
  });

  it('ignores params that are not strings', () => {
    const [where] = at({ storyId: 42, view: {} }).current;
    expect(where.story).toBeUndefined();
    expect(where.view).toBeUndefined();
  });

  it('reads the screenshot flag from its PRESENCE in the search', () => {
    expect(at({ storyId: 'button' }, { shot: '' }).current[0].shot).toBe(true);
    expect(at({ storyId: 'button' }, {}).current[0].shot).toBe(false);
  });
});

describe('navigating', () => {
  it('drops the view segment for the preview', () => {
    const [, go] = at({ storyId: 'button', view: 'matrix' }).current;
    go({ view: 'preview' });
    expect(went().to).toBe('/story/$storyId');
    expect(went().params).toEqual({ storyId: 'button' });
  });

  it('writes a view segment with a DASH', () => {
    const [, go] = at({ storyId: 'poster-card' }).current;
    go({ view: 'scene:1' });
    expect(went().to).toBe('/story/$storyId/$view');
    expect(went().params).toEqual({ storyId: 'poster-card', view: 'scene-1' });
  });

  it('keeps the current story when only the tab changes', () => {
    const [, go] = at({ storyId: 'button' }).current;
    go({ view: 'matrix' });
    expect(went().params).toEqual({ storyId: 'button', view: 'matrix' });
  });

  it('keeps the current tab when only the story changes', () => {
    const [, go] = at({ storyId: 'button', view: 'matrix' }).current;
    go({ story: 'chip' });
    expect(went().params).toEqual({ storyId: 'chip', view: 'matrix' });
  });

  it('does nothing when there is no story anywhere', () => {
    const [, go] = at({}).current;
    go({ view: 'matrix' });
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('what Back should undo', () => {
  it('REPLACES when only the tab changes', () => {
    const [, go] = at({ storyId: 'button' }).current;
    go({ view: 'matrix' });
    expect(went().replace).toBe(true);
  });

  it('PUSHES when a different component is opened', () => {
    const [, go] = at({ storyId: 'button' }).current;
    go({ story: 'chip' });
    expect(went().replace).toBe(false);
  });

  it('lets the caller override either way', () => {
    const [, go] = at({ storyId: 'button' }).current;
    go({ story: 'chip' }, { replace: true });
    expect(went().replace).toBe(true);
  });
});

describe('the routes the host declares', () => {
  it('uses the host’s own paths when it mounts the workbench elsewhere', () => {
    route.params = { storyId: 'button' };
    route.search = {};
    const useRoute = tanstackRouter({
      storyRoute: '/design/$storyId',
      viewRoute: '/design/$storyId/$view',
    });
    const { result } = renderHook(() => useRoute());
    result.current[1]({ view: 'matrix' });
    expect(went().to).toBe('/design/$storyId/$view');
  });

  it('defaults to the documented pair', () => {
    const [, go] = at({ storyId: 'button' }).current;
    go({ view: 'matrix' });
    expect(went().to).toBe('/story/$storyId/$view');
  });
});
