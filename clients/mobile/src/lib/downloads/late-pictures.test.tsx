import type { StoryboardManifest } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { onlineManager } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appIs } from '#mobile/lib/phone-screen.fixture';
import {
  ADULT,
  filmFiles,
  flush,
  mounted,
  owned,
  resetDownloads,
  session,
  store,
} from './downloads.fixture';

const PREVIEWS: StoryboardManifest = {
  url: 'https://attic/sb.img',
  interval: 10,
  tileW: 160,
  tileH: 90,
  cols: 1,
  rows: 1,
  count: 1,
  duration: 10,
};

const asked = vi.fn<(id: string) => Promise<StoryboardManifest | 'pending' | null>>();

const saved = (id: string) => ({
  manifest: PREVIEWS,
  spritePath: expect.stringMatching(new RegExp(`/${id}\\.sb\\.img$`)),
});

const heat = () => owned('a', 'u1');

async function leavesAndComesBack() {
  act(() => appIs('hidden'));
  await flush();
  act(() => appIs('visible'));
  await flush();
}

beforeEach(() => {
  resetDownloads();
  asked.mockResolvedValue(PREVIEWS);
  session.client = fakeClient({
    media: {
      storyboard: asked,
      artwork: { resolve: (url) => url ?? null, posterFor: ({ id }) => `/api/items/${id}/poster` },
    },
  });
  store.readIndex.mockResolvedValue([owned('a', 'u1'), owned('b', 'u1')]);
});

afterEach(() => onlineManager.setOnline(true));

describe('the previews of a title downloaded before the server had made them', () => {
  it('are taken once the downloads are read, each title keeping its place', async () => {
    const view = await mounted();

    expect(view.result.current.entries).toEqual([
      { ...owned('a', 'u1'), storyboard: saved('a') },
      { ...owned('b', 'u1'), storyboard: saved('b') },
    ]);
    expect(store.writeIndex).toHaveBeenLastCalledWith(view.result.current.everyone);
  });

  it('are asked for again when the app comes back on screen', async () => {
    asked.mockResolvedValue('pending');
    const view = await mounted();
    asked.mockResolvedValue(PREVIEWS);

    await leavesAndComesBack();

    expect(view.result.current.entries.map((e) => e.storyboard)).toEqual([saved('a'), saved('b')]);
  });

  it('wait for the server to be within reach', async () => {
    onlineManager.setOnline(false);
    const view = await mounted();
    const askedAway = asked.mock.calls.length;

    act(() => onlineManager.setOnline(true));
    await flush();

    expect(askedAway).toBe(0);
    expect(view.result.current.entries[0]?.storyboard).toEqual(saved('a'));
  });

  it('are not asked for twice', async () => {
    await mounted();

    await leavesAndComesBack();

    expect(asked.mock.calls).toEqual([['a'], ['b']]);
  });

  it('stop being asked for once the app leaves the screen', async () => {
    const SLOW_MS = 1000;
    asked.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve('pending'), SLOW_MS)),
    );
    await mounted();

    act(() => appIs('hidden'));
    await act(() => vi.advanceTimersByTimeAsync(SLOW_MS));

    expect(asked.mock.calls).toEqual([['a']]);
  });

  it('are not asked for on behalf of another account', async () => {
    store.readIndex.mockResolvedValue([owned('a', 'u2')]);

    await mounted();

    expect(session.account).toBe(ADULT);
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('the poster of a title an earlier build downloaded', () => {
  const poster = expect.stringMatching(/\/a\.poster\.img$/);

  it('is taken for its .kmov, with the previews it came without', async () => {
    filmFiles.played = true;
    store.readIndex.mockResolvedValue([heat()]);

    const view = await mounted();

    const complete = { ...heat(), storyboard: saved('a'), posterPath: poster };
    expect(view.result.current.entries).toEqual([complete]);
    expect(filmFiles.packAll).toHaveBeenLastCalledWith([complete]);
  });

  it('is taken once the previews are there already', async () => {
    filmFiles.played = true;
    const storyboard = { manifest: PREVIEWS, spritePath: 'file:///docs/a.sb.img' };
    store.readIndex.mockResolvedValue([{ ...heat(), storyboard }]);

    const view = await mounted();

    expect(asked).not.toHaveBeenCalled();
    expect(view.result.current.entries).toEqual([{ ...heat(), storyboard, posterPath: poster }]);
  });

  it('is left where no .kmov is kept', async () => {
    store.readIndex.mockResolvedValue([heat()]);

    const view = await mounted();

    expect(view.result.current.entries[0]?.posterPath).toBeUndefined();
  });
});
