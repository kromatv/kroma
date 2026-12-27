import type { ActivityStore } from '@kromatv/widgets/activities';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import type { Pace } from '#mobile/lib/downloads/pace/pace-meter';
import { resetSignedInPhone, signedInPhone } from '#mobile/screens/signed-in-phone.fixture';
import type { Transfer } from './transfers';

const held = vi.hoisted(() => {
  const downloading: Transfer[] = [];
  const paused: Transfer[] = [];
  const queuedItems: Transfer['item'][] = [];
  const pace: Pace = { rate: null, carried: {} };
  const arrived: string[] = [];
  const store: { current: ActivityStore | null } = { current: null };
  return {
    pace,
    arrived,
    store,
    redraws: new Set<() => void>(),
    downloads: {
      downloading,
      paused,
      queuedItems,
      loaded: true,
      smaller: new Set<string>(),
      pace: { subscribe: () => () => undefined, read: () => held.pace },
      stateFor: (id: string) => ({ status: held.arrived.includes(id) ? 'done' : 'none' }),
      pause: vi.fn(),
      resume: vi.fn(),
    },
  };
});

vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/signed-in-phone.fixture')).i18nStub,
);
vi.mock('#mobile/lib/session', () => ({ useClient: () => signedInPhone.client }));
vi.mock('#mobile/lib/downloads', async () => {
  const { useReducer, useEffect } = await import('react');
  return {
    useDownloads: () => {
      const [downloads, redraw] = useReducer(() => ({ ...held.downloads }), { ...held.downloads });
      useEffect(() => void held.redraws.add(redraw), []);
      return downloads;
    },
  };
});
vi.mock('@kromatv/widgets/activities', () => ({
  get activities() {
    return held.store.current;
  },
}));

const { DownloadsActivity } = await import('./downloads-activity.component');

const GB = 2 ** 30;
const HEAT = movie([]);
const DUNDIES = episodeOf('office');

function island() {
  const answers: ((action: string) => void)[] = [];
  const store = {
    show: vi.fn<ActivityStore['show']>(() => Promise.resolve()),
    end: vi.fn<ActivityStore['end']>(() => Promise.reject(new Error('no activity'))),
    onPress: (_kind: string, hear: (action: string) => void) => {
      answers.push(hear);
      return () => undefined;
    },
  };
  held.store.current = store;
  return { ...store, press: (action: string) => answers.forEach((answer) => answer(action)) };
}

function change(downloads: Partial<typeof held.downloads>): void {
  Object.assign(held.downloads, downloads);
  act(() => held.redraws.forEach((redraw) => redraw()));
}

beforeEach(() => {
  vi.useFakeTimers();
  held.redraws.clear();
  resetSignedInPhone();
  Object.assign(held.downloads, { downloading: [], paused: [], queuedItems: [], loaded: true });
  held.pace = { rate: GB / 100, carried: { [HEAT.id]: { done: GB, total: 2 * GB } } };
  held.arrived.length = 0;
});

describe('the downloads on the Lock Screen', () => {
  it('are shown while there are any, with the poster of the one on its way', () => {
    const { show, end } = island();
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];

    render(<DownloadsActivity />);
    vi.advanceTimersByTime(60_000);

    expect(show).toHaveBeenCalledWith({
      activity: expect.objectContaining({ title: 'Heat', elapsed: 100, total: 200, runs: true }),
      picture: {
        url: signedInPhone.client.media.artwork.posterFor(HEAT, 160),
        file: expect.stringMatching(/^[a-z\d]+$/),
      },
    });
    expect(end).not.toHaveBeenCalled();
  });

  it('count what is left, over a bar that keeps what has already arrived', () => {
    const { show } = island();
    held.pace.carried = {
      arrived: { done: 4 * GB, total: 4 * GB },
      [DUNDIES.id]: { done: 0, total: 2 * GB },
      [HEAT.id]: { done: 0, total: 2 * GB },
    };
    held.downloads.downloading = [{ item: DUNDIES, progress: 0, mode: 'downloading' }];
    held.downloads.queuedItems = [HEAT];

    render(<DownloadsActivity />);

    expect(show.mock.calls[0]?.[0].activity).toMatchObject({
      title: 'content.titleCount 2',
      elapsed: 400,
      total: 800,
    });
  });

  it('are the last title alone once the others have left, over its own bar', () => {
    const { show } = island();
    held.pace.carried = {
      arrived: { done: 2 * GB, total: 2 * GB },
      [HEAT.id]: { done: GB, total: 4 * GB },
    };
    held.downloads.downloading = [{ item: HEAT, progress: 0.25, mode: 'downloading' }];

    render(<DownloadsActivity />);

    expect(show.mock.calls[0]?.[0].activity).toMatchObject({
      title: 'Heat',
      elapsed: 100,
      total: 400,
    });
  });

  it('say that they are here once the last one is', () => {
    const { end } = island();
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];
    render(<DownloadsActivity />);

    held.arrived.push(HEAT.id);
    change({ downloading: [] });
    vi.advanceTimersByTime(5_000);

    expect(end.mock.calls).toEqual([
      ['downloads', expect.objectContaining({ title: 'Heat', detail: 'offline.downloaded' })],
    ]);
  });

  it('are gone once they were cancelled', () => {
    const { end } = island();
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];
    render(<DownloadsActivity />);

    change({ downloading: [] });
    vi.advanceTimersByTime(5_000);

    expect(end.mock.calls).toEqual([['downloads', null]]);
  });

  it('wait for the queue of the last launch before they end', () => {
    const { end } = island();
    held.downloads.loaded = false;
    render(<DownloadsActivity />);

    change({ loaded: true });
    vi.advanceTimersByTime(4_000);
    change({ queuedItems: [HEAT] });
    vi.advanceTimersByTime(60_000);

    expect(end).not.toHaveBeenCalled();
  });

  it('go with the account', () => {
    const { end } = island();
    const { unmount } = render(<DownloadsActivity />);

    unmount();

    expect(end).toHaveBeenCalledWith('downloads');
  });

  it('are left alone where the system has no Live Activities', () => {
    held.store.current = null;

    const { container } = render(<DownloadsActivity />);

    expect(container.childElementCount).toBe(0);
  });
});

describe('the button on the Lock Screen', () => {
  it('pauses what downloads, and takes up what is paused', () => {
    const { press } = island();
    held.downloads.downloading = [{ item: HEAT, progress: 0.5, mode: 'downloading' }];
    held.downloads.paused = [{ item: DUNDIES, progress: 0.2, mode: 'paused' }];
    render(<DownloadsActivity />);

    act(() => press('pause'));
    expect(held.downloads.pause.mock.calls).toEqual([[HEAT.id]]);
    expect(held.downloads.resume).not.toHaveBeenCalled();

    act(() => press('resume'));
    expect(held.downloads.pause).toHaveBeenCalledOnce();
    expect(held.downloads.resume.mock.calls).toEqual([[DUNDIES.id]]);
  });
});
