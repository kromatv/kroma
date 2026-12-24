// @vitest-environment jsdom

import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT,
  cleanupEngineFixture,
  ITEM,
  playFor,
  player,
  reachReady,
  renderHook,
  resetEngineFixture,
  useFixtureEngine,
} from './engine.fixture';
import { nativeLog } from './native-log.fixture';

const FILE = 'file:///film.mp4';

beforeEach(resetEngineFixture);
afterEach(cleanupEngineFixture);

function withSubtitle(localUri?: string) {
  let subtitle: string | null = null;
  const view = renderHook(() => useFixtureEngine(CLIENT, ITEM, 0, localUri, 0, subtitle));
  return {
    ...view,
    choose: (next: string | null) => {
      subtitle = next;
      view.rerender();
    },
  };
}

describe('changing the subtitle', () => {
  it('reloads the stream from the server at the same place', async () => {
    const view = withSubtitle();
    await reachReady();
    await playFor(60);
    const log = nativeLog(player());

    view.choose('3');
    await waitFor(() => expect(view.result.current.mode).toBe('master'));

    expect(log).toEqual(['open hls://itm_1@60']);
  });

  it('reloads nothing for a download', async () => {
    const view = withSubtitle(FILE);
    await reachReady();
    const log = nativeLog(player());

    view.choose('3');

    expect(log).toEqual([]);
  });

  it('reloads nothing once the engine is shut down', async () => {
    const view = withSubtitle();
    await reachReady();
    act(() => view.result.current.shutdown());
    const urls = vi.spyOn(CLIENT.media, 'hlsMasterUrl');

    view.choose('3');

    expect(urls).not.toHaveBeenCalled();
    urls.mockRestore();
  });
});
