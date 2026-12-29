import { act, fireEvent, render, screen } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Phone {
  reachable: boolean;
  isConnected: boolean | undefined;
  type: string;
  path: string;
  isFilmOver: boolean;
}

const HOME: Phone = {
  reachable: true,
  isConnected: true,
  type: 'CELLULAR',
  path: '/',
  isFilmOver: true,
};
const MINUTE = 60_000;

const phone = vi.hoisted(() => {
  const now: Phone = {
    reachable: true,
    isConnected: true,
    type: 'CELLULAR',
    path: '/',
    isFilmOver: true,
  };
  return {
    now,
    readers: new Set<() => void>(),
    entries: [{ itemId: 'dune' }],
    push: vi.fn(),
  };
});

function usePhone<Key extends keyof Phone>(key: Key): Phone[Key] {
  return useSyncExternalStore(
    (onChange) => {
      phone.readers.add(onChange);
      return () => phone.readers.delete(onChange);
    },
    () => phone.now[key],
  );
}

vi.mock('expo-router', () => ({
  usePathname: () => usePhone('path'),
  useRouter: () => ({ push: phone.push }),
}));
vi.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI' },
  useNetworkState: () => ({ isConnected: usePhone('isConnected'), type: usePhone('type') }),
}));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => ({ entries: phone.entries }) }));
vi.mock('#mobile/lib/brand-film', () => ({
  useBrandFilm: () => ({ isOver: usePhone('isFilmOver') }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ serverUrl: 'https://max.kroma.direct' }),
}));
vi.mock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => usePhone('reachable'),
}));

const { OfflineNotice } = await import('./offline-notice.component');

const UNPLUGGED = { reachable: false, isConnected: false };
const BACK = { reachable: true, isConnected: true };

function becomes(next: Partial<Phone>) {
  act(() => {
    phone.now = { ...phone.now, ...next };
    for (const onChange of phone.readers) {
      onChange();
    }
  });
}

function after(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

const notice = () => screen.queryByText('offline.noticeTitle');

beforeEach(() => {
  vi.useFakeTimers();
  phone.now = HOME;
  phone.entries = [{ itemId: 'dune' }];
});

describe('the notice that the app is offline', () => {
  it('comes up a moment after the phone lost its network and leads to the downloads', () => {
    render(<OfflineNotice />);

    becomes(UNPLUGGED);
    const atOnce = notice();
    after(1000);
    fireEvent.click(screen.getByRole('button', { name: 'offline.openDownloads' }));

    expect(atOnce).toBeNull();
    expect(phone.push).toHaveBeenCalledWith('/downloads');
    expect(notice()).toBeNull();
  });

  it('comes up on an app opened with no network', () => {
    phone.now = { ...HOME, ...UNPLUGGED };

    render(<OfflineNotice />);
    after(1000);

    expect(screen.getByText('offline.noticeHint')).toBeTruthy();
  });

  it('leaves the brand film alone and comes up after it', () => {
    phone.now = { ...HOME, ...UNPLUGGED, isFilmOver: false };
    render(<OfflineNotice />);

    after(10_000);
    const during = notice();
    becomes({ isFilmOver: true });
    after(1000);

    expect(during).toBeNull();
    expect(notice()).toBeTruthy();
  });

  it('waits longer for a server that stays silent on a phone with a network', () => {
    render(<OfflineNotice />);

    becomes({ reachable: false });
    after(5999);
    const early = notice();
    after(1);

    expect(early).toBeNull();
    expect(notice()).toBeTruthy();
  });

  it('says nothing of a server that answers again by then', () => {
    render(<OfflineNotice />);

    becomes({ reachable: false });
    after(3000);
    becomes(BACK);
    after(MINUTE);

    expect(notice()).toBeNull();
  });

  it('offers only a way out on a phone that holds no download', () => {
    phone.entries = [];
    render(<OfflineNotice />);

    becomes(UNPLUGGED);
    after(1000);
    const offered = screen.queryByRole('button', { name: 'offline.openDownloads' });
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));

    expect(offered).toBeNull();
    expect(notice()).toBeNull();
  });

  it('says on a Wi-Fi that it may be what blocks the server', () => {
    phone.now = { ...HOME, type: 'WIFI' };
    render(<OfflineNotice />);

    becomes({ reachable: false });
    after(6000);

    expect(screen.getByText('offline.noticeWifiHint')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'offline.openDownloads' })).toBeTruthy();
  });

  it('goes away by itself once the server answers', () => {
    render(<OfflineNotice />);
    becomes(UNPLUGGED);
    after(1000);

    becomes(BACK);

    expect(notice()).toBeNull();
  });
});

function toldOnce() {
  render(<OfflineNotice />);
  becomes(UNPLUGGED);
  after(1000);
  fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
}

describe('how often the notice comes up', () => {
  it('is said once per outage, however long it lasts', () => {
    toldOnce();

    after(31 * MINUTE);
    becomes({ path: '/downloads' });
    becomes({ path: '/' });
    after(MINUTE);

    expect(notice()).toBeNull();
  });

  it('stays quiet when the network drops again within half an hour', () => {
    toldOnce();

    becomes(BACK);
    after(10 * MINUTE);
    becomes(UNPLUGGED);
    after(MINUTE);

    expect(notice()).toBeNull();
  });

  it('comes up again for an outage half an hour later', () => {
    toldOnce();

    becomes(BACK);
    after(30 * MINUTE);
    becomes(UNPLUGGED);
    after(1000);

    expect(notice()).toBeTruthy();
  });

  it.each(['/player/dune', '/trailer/movie/1', '/cast', '/downloads'])(
    'is held back over %s until the person leaves it',
    (path) => {
      phone.now = { ...HOME, path };
      render(<OfflineNotice />);

      becomes(UNPLUGGED);
      after(MINUTE);
      const meanwhile = notice();
      becomes({ path: '/' });
      after(1000);

      expect(meanwhile).toBeNull();
      expect(notice()).toBeTruthy();
    },
  );
});
