// @vitest-environment jsdom

import type { User } from '@kromatv/client/accounts';
import { ItemId, ShowId } from '@kromatv/client/media';
import { act, cleanup, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MyListMark, MyListProvider, useMyList } from './mylist';
import { openForViewer, type TitleServer, viewer } from './viewer-ids.fixture';

const KEPT = ItemId.parse('kept');
const NEW = ItemId.parse('new');
const SHOW = ShowId.parse('show');

function open(server: TitleServer, session?: { user: User | null; ready?: boolean }) {
  const { result, ...page } = openForViewer(server, {
    hook: useMyList,
    Provider: MyListProvider,
    session,
  });
  return { list: result, ...page };
}

async function loaded(server: TitleServer) {
  const page = open(server);
  await waitFor(() => expect(page.list.current.ready).toBe(true));
  return page;
}

afterEach(cleanup);

describe('the list of the viewer', () => {
  it('is what the server holds, in its order', async () => {
    const page = await loaded({ held: ['kept', 'show'] });

    expect(page.list.current.ids).toEqual(['kept', 'show']);
    expect(page.list.current.inList(SHOW)).toBe(true);
    expect(page.list.current.inList(NEW)).toBe(false);
    expect(page.sent()).toEqual(['GET /my-list']);
  });

  it('is empty, and ready, when the server fails to say', async () => {
    const page = await loaded({ held: null });

    expect(page.list.current.ids).toEqual([]);
  });

  it('is not asked for while the session is being opened', () => {
    const page = open({ held: ['kept'] }, { user: viewer('ada'), ready: false });

    expect(page.list.current.ready).toBe(false);
    expect(page.sent()).toEqual([]);
  });

  it('is empty for a visitor, who can add nothing', () => {
    const page = open({ held: ['kept'] }, { user: null });

    act(() => page.list.current.toggle(KEPT));

    expect(page.list.current.ready).toBe(true);
    expect(page.list.current.ids).toEqual([]);
    expect(page.sent()).toEqual([]);
  });

  it('is gone the moment the viewer signs out', async () => {
    const page = await loaded({ held: ['kept'] });

    page.becomes(null);

    expect(page.list.current.inList(KEPT)).toBe(false);
  });
});

describe('changing the list', () => {
  it('puts a title first at once and tells the server', async () => {
    const page = await loaded({ held: ['kept'] });

    act(() => page.list.current.toggle(NEW));

    expect(page.list.current.ids).toEqual(['new', 'kept']);
    expect(page.sent()).toEqual(['GET /my-list', 'PUT /my-list/new']);
  });

  it('takes a title off at once and tells the server', async () => {
    const page = await loaded({ held: ['kept', 'show'] });

    act(() => page.list.current.toggle(KEPT));

    expect(page.list.current.ids).toEqual(['show']);
    expect(page.sent()).toEqual(['GET /my-list', 'DELETE /my-list/kept']);
  });

  it('holds a title once when it is pressed twice before the page draws', async () => {
    const page = await loaded({ held: ['kept'] });

    act(() => {
      page.list.current.toggle(NEW);
      page.list.current.toggle(NEW);
    });

    expect(page.list.current.ids).toEqual(['new', 'kept']);
  });

  it('is undone when the server refuses the title', async () => {
    const page = await loaded({ held: ['kept'], refuses: true });

    act(() => page.list.current.toggle(NEW));
    expect(page.list.current.inList(NEW)).toBe(true);

    await waitFor(() => expect(page.list.current.ids).toEqual(['kept']));
  });

  it('puts a title back when the server refuses to take it off', async () => {
    const page = await loaded({ held: ['kept', 'show'], refuses: true });

    act(() => page.list.current.toggle(SHOW));
    expect(page.list.current.inList(SHOW)).toBe(false);

    await waitFor(() => expect(page.list.current.ids).toEqual(['show', 'kept']));
  });
});

describe('the mark of a title', () => {
  it('says whether it is on the list, and changes it when pressed', async () => {
    const page = openForViewer(
      { held: ['kept'] },
      {
        hook: useMyList,
        Provider: ({ children }) => (
          <MyListProvider>
            {children}
            <MyListMark id={KEPT}>
              {({ inList, toggle }) => (
                <button type="button" onClick={toggle}>
                  {inList ? 'kept' : 'not kept'}
                </button>
              )}
            </MyListMark>
          </MyListProvider>
        ),
      },
    );
    await waitFor(() => expect(page.result.current.ready).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'kept' }));

    expect(screen.getByRole('button', { name: 'not kept' })).toBeTruthy();
  });
});

it('cannot be read outside its provider', () => {
  expect(() => renderHook(() => useMyList())).toThrow(/within <MyListProvider>/);
});
