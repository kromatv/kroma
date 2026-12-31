import type { TimeFormatPref } from '@kromatv/core/react';
import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Alert, type AlertButton } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ user: { id: 'u1', kids: false } }));
const time = vi.hoisted((): { pref: TimeFormatPref | null } => ({ pref: null }));
const storage = vi.hoisted(() => ({
  bytes: 2048,
  left: { entries: new Array<unknown>(), bytes: 0, drop: vi.fn(() => Promise.resolve()) },
  clear: vi.fn(() => Promise.resolve()),
}));

const icons = vi.hoisted(() => ({ canChange: true }));
const push = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/app-icons', () => ({
  get canChangeAppIcon() {
    return icons.canChange;
  },
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('#mobile/lib/bar-room.hook', () => ({ useUnderBar: () => ({}) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: undefined }) }));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string) => key,
  useI18n: () => ({ locale: 'en' }),
}));
vi.mock('#mobile/lib/time-format-pref.hook', () => ({ useTimeFormatPref: () => time.pref }));
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ serverUrl: 'https://kroma.local', user: app.user }),
  useClient: () => ({ query: { media: { health: () => ({}) } } }),
}));
vi.mock('#mobile/components/page-header.component', () => ({ PageHeader: () => null }));
vi.mock('#mobile/lib/layout', () => ({ boxed: () => ({}), contentWidth: { form: 560 } }));
vi.mock('#mobile/components/ui', () => ({
  Screen: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('#mobile/lib/build-info', () => ({
  buildInfo: { version: '1.0.0', commit: 'abc', branch: 'main', buildDate: null, repository: null },
}));

vi.mock('#mobile/lib/offline/kept-art.hook', () => ({ useKeptArtBytes: () => storage.bytes }));
vi.mock('#mobile/lib/offline/phone-art', () => ({ clearPhoneArt: storage.clear }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({ ahead: { room: 0, taken: [], setRoom: vi.fn() } }),
}));
vi.mock('#mobile/lib/downloads/left-behind.hook', () => ({ useLeftBehind: () => storage.left }));

const { default: Settings } = await import('./settings-screen.component');

function confirmed(label: string): void {
  const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  fireEvent.click(screen.getByText(label));
  const buttons: AlertButton[] = alert.mock.calls[0]?.[2] ?? [];
  buttons.find((button) => button.style === 'destructive')?.onPress?.();
}

const page = () => (
  <KitProvider config={{}}>
    <Settings />
  </KitProvider>
);

afterEach(() => {
  icons.canChange = true;
  app.user = { id: 'u1', kids: false };
  time.pref = null;
  storage.left = { entries: [], bytes: 0, drop: vi.fn(() => Promise.resolve()) };
});

describe('the settings screen', () => {
  it('sends crash reports only once the person turns it on', () => {
    render(page());
    const line = screen.getByRole('switch', { name: 'settings.crashReporting' });
    expect(line.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(line);

    expect(line.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('kroma.crashReports')).toBe('1');
  });

  it("leads to the app's icons", () => {
    render(page());

    fireEvent.click(screen.getByText('appIcon.title'));

    expect(push).toHaveBeenCalledWith('/settings/app-icon');
  });

  it('offers no icon where the system keeps the one of the install', () => {
    icons.canChange = false;

    render(page());

    expect(screen.queryByText('appIcon.title')).toBeNull();
  });

  it('leads to the notification choices', () => {
    render(page());

    expect(screen.getByText('notifications.settings')).toBeTruthy();
  });

  it('keeps the notification choices from a Kids session, which the server refuses it', () => {
    app.user = { id: 'kid', kids: true };

    render(page());

    expect(screen.queryByText('notifications.settings')).toBeNull();
    expect(screen.getByText('account.uiLanguage')).toBeTruthy();
  });

  it('offers no clock on a server too old to keep it', () => {
    render(page());

    expect(screen.queryByRole('combobox', { name: /timeFormat.title/ })).toBeNull();
  });

  it('offers the clocks times are written on', () => {
    const choose = vi.fn(() => Promise.resolve());
    time.pref = { value: 'auto', choose };

    render(page());
    fireEvent.click(screen.getByRole('combobox', { name: /timeFormat.title/ }));
    fireEvent.click(screen.getByRole('option', { name: 'timeFormat.twentyFourHour' }));

    expect(choose).toHaveBeenCalledExactlyOnceWith('24h');
  });

  it('names the version of the server apart from the version of the app', () => {
    render(page());

    expect(screen.getByText('about.serverVersion')).toBeTruthy();
    expect(screen.getByText('about.appVersion')).toBeTruthy();
    expect(screen.getByText('v1.0.0')).toBeTruthy();
    expect(screen.queryByText('about.version')).toBeNull();
  });

  it('lets downloads keep only the profile audio language, off until asked', () => {
    render(page());
    const onlyMine = screen.getByRole('switch', { name: 'offline.onlyMyAudio' });
    const before = onlyMine.getAttribute('aria-checked');

    fireEvent.click(onlyMine);

    expect(before).toBe('false');
    expect(onlyMine.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('kroma.downloads.onlyMyAudio')).toBe('1');
  });

  it('asks which version to download only once told to', () => {
    render(page());
    const asks = screen.getByRole('switch', { name: 'offline.asksVersion' });
    const before = asks.getAttribute('aria-checked');

    fireEvent.click(asks);

    expect(before).toBe('false');
    expect(localStorage.getItem('kroma.downloads.asksSize')).toBe('1');
  });

  it('says how much the phone may download by itself', () => {
    render(page());

    expect(screen.getByRole('combobox', { name: /offline\.ahead/ })).toBeTruthy();
    expect(screen.getByText('offline.aheadHint')).toBeTruthy();
  });

  it('clears the kept images once asked twice', () => {
    render(page());

    confirmed('offline.keptImages');

    expect(storage.clear).toHaveBeenCalledTimes(1);
  });

  it('deletes the downloads of accounts signed out of the phone once asked twice', () => {
    storage.left = { entries: [{}], bytes: 4096, drop: vi.fn(() => Promise.resolve()) };
    render(page());

    confirmed('offline.otherAccounts');

    expect(storage.left.drop).toHaveBeenCalledTimes(1);
  });

  it('offers no such deletion with nothing left behind, nor to a Kids session', () => {
    render(page());
    const none = screen.queryByText('offline.otherAccounts');
    cleanup();
    storage.left = { entries: [{}], bytes: 4096, drop: vi.fn(() => Promise.resolve()) };
    app.user = { id: 'kid', kids: true };
    render(page());

    expect(none).toBeNull();
    expect(screen.queryByText('offline.otherAccounts')).toBeNull();
  });
});
