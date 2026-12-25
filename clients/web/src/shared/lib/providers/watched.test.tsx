// @vitest-environment jsdom

import type { User } from '@kromatv/client/accounts';
import { ItemId, ShowId } from '@kromatv/client/media';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openForViewer, type TitleServer, viewer } from './viewer-ids.fixture';
import { useWatched, WatchedProvider } from './watched';

const refused = vi.hoisted(() => vi.fn());

vi.mock('#web/shared/lib/use-refused.hook', () => ({ useRefused: () => refused }));

const SEEN = ItemId.parse('seen');
const NEW = ItemId.parse('new');
const SHOW = ShowId.parse('show');

function open(server: TitleServer, session?: { user: User | null; ready?: boolean }) {
  const { result, ...page } = openForViewer(server, {
    hook: useWatched,
    Provider: WatchedProvider,
    session,
  });
  return { watched: result, ...page };
}

async function loaded(server: TitleServer) {
  const page = open(server);
  await waitFor(() => expect(page.watched.current.ready).toBe(true));
  return page;
}

afterEach(() => {
  cleanup();
  refused.mockClear();
});

describe('the titles the viewer watched', () => {
  it('are what the server holds, asked once', async () => {
    const page = await loaded({ held: ['seen', 'show'] });

    expect(page.watched.current.ids).toEqual(['seen', 'show']);
    expect(page.watched.current.isWatched(SEEN)).toBe(true);
    expect(page.watched.current.isWatched(SHOW)).toBe(true);
    expect(page.watched.current.isWatched(NEW)).toBe(false);
    expect(page.sent()).toEqual(['GET /watched']);
  });

  it('are none, and ready, when the server fails to say', async () => {
    const page = await loaded({ held: null });

    expect(page.watched.current.ids).toEqual([]);
  });

  it('are not known while they load, or while the session is being opened', () => {
    const loading = open({ held: [] });
    const opening = open({ held: [] }, { user: viewer('ada'), ready: false });

    expect(loading.watched.current.ready).toBe(false);
    expect(opening.watched.current.ready).toBe(false);
    expect(opening.sent()).toEqual([]);
  });

  it('are none for a visitor, who can mark nothing', () => {
    const page = open({ held: ['seen'] }, { user: null });

    act(() => page.watched.current.toggleWatched(SEEN));
    act(() => page.watched.current.noteWatched(SEEN));

    expect(page.watched.current.ready).toBe(true);
    expect(page.watched.current.ids).toEqual([]);
    expect(page.sent()).toEqual([]);
  });

  it('are gone the moment the viewer signs out', async () => {
    const page = await loaded({ held: ['seen'] });

    page.becomes(null);

    expect(page.watched.current.isWatched(SEEN)).toBe(false);
    expect(page.watched.current.ready).toBe(true);
  });

  it('are asked again for the next viewer', async () => {
    const server: TitleServer = { held: ['seen'] };
    const page = await loaded(server);

    server.held = ['show'];
    page.becomes(viewer('lea'));
    expect(page.watched.current.ready).toBe(false);

    await waitFor(() => expect(page.watched.current.ids).toEqual(['show']));
    expect(page.watched.current.ready).toBe(true);
  });

  it('never show those of the viewer before while the next ones load, or when they fail', async () => {
    const server: TitleServer = { held: ['seen'] };
    const page = await loaded(server);

    server.held = null;
    page.becomes(viewer('lea'));
    expect(page.watched.current.isWatched(SEEN)).toBe(false);

    await waitFor(() => expect(page.watched.current.ready).toBe(true));
    expect(page.watched.current.ids).toEqual([]);
  });

  it('never show those of the viewer before, whose answer comes back late', async () => {
    const server: TitleServer = { held: ['seen'] };
    const page = open(server);

    server.held = null;
    page.becomes(viewer('lea'));

    await waitFor(() => expect(page.watched.current.ready).toBe(true));
    expect(page.watched.current.ids).toEqual([]);
  });

  it.each([{ held: ['seen'] }, { held: null }])(
    'stay unknown once the page closed on %j',
    async (server) => {
      const page = open(server);

      page.unmount();
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(page.watched.current.ready).toBe(false);
    },
  );
});

describe('marking a title', () => {
  it('shows it as watched at once and tells the server', async () => {
    const page = await loaded({ held: ['seen'] });

    act(() => page.watched.current.toggleWatched(NEW));

    expect(page.watched.current.ids).toEqual(['seen', 'new']);
    expect(page.sent()).toContain('PUT /watched/new');
  });

  it('takes it back off at once and tells the server', async () => {
    const page = await loaded({ held: ['seen', 'show'] });

    act(() => page.watched.current.toggleWatched(SEEN));

    expect(page.watched.current.ids).toEqual(['show']);
    expect(page.sent()).toContain('DELETE /watched/seen');
  });

  it('tells the server once when it is pressed twice before the page draws', async () => {
    const page = await loaded({ held: [] });

    act(() => {
      page.watched.current.setWatched(NEW, true);
      page.watched.current.setWatched(NEW, true);
    });

    expect(page.sent()).toHaveLength(2);
  });

  it('is undone when the server refuses it, which says why', async () => {
    const page = await loaded({ held: ['seen'], refuses: true });

    act(() => page.watched.current.toggleWatched(NEW));
    expect(page.watched.current.isWatched(NEW)).toBe(true);

    await waitFor(() => expect(page.watched.current.isWatched(NEW)).toBe(false));
    expect(page.watched.current.isWatched(SEEN)).toBe(true);
    expect(refused).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: 500 }));
  });

  it('is undone for whoever pressed it, not for the next viewer', async () => {
    const page = await loaded({ held: ['seen', 'new'], refuses: true });

    act(() => page.watched.current.toggleWatched(SEEN));
    page.becomes(viewer('lea'));
    await waitFor(() => expect(page.watched.current.ready).toBe(true));

    expect(page.watched.current.ids).toEqual(['seen', 'new']);
  });

  it('is put back when the server refuses to take it off', async () => {
    const page = await loaded({ held: ['seen'], refuses: true });

    act(() => page.watched.current.toggleWatched(SEEN));
    expect(page.watched.current.isWatched(SEEN)).toBe(false);

    await waitFor(() => expect(page.watched.current.isWatched(SEEN)).toBe(true));
  });
});

describe('a title the server marked by itself', () => {
  it('shows as watched without telling the server', async () => {
    const page = await loaded({ held: ['seen'] });

    act(() => page.watched.current.noteWatched(NEW));

    expect(page.watched.current.ids).toEqual(['seen', 'new']);
    expect(page.sent()).toHaveLength(1);
  });

  it('changes nothing when it already showed as watched', async () => {
    const page = await loaded({ held: ['seen'] });
    const before = page.watched.current.ids;

    act(() => page.watched.current.noteWatched(SEEN));

    expect(page.watched.current.ids).toBe(before);
  });
});

it('cannot be read outside its provider', () => {
  expect(() => renderHook(() => useWatched())).toThrow(/within <WatchedProvider>/);
});
