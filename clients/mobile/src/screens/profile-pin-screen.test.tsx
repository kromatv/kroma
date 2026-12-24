// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { type User, UserId } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { onScreen } from '@kromatv/ui/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kept, keychain, resetKeychain } from '#mobile/lib/keychain.fixture';

const SERVER = 'https://attic';
const VAULT = 'kroma.mobile.pin.';
const LOCK = 'kroma.mobile.pref.biolock.';
const OPTED_OUT = 'kroma.mobile.pref.bio.';

interface Phone {
  user: User | null;
  client: unknown;
  readers: Set<() => void>;
}

const phone = vi.hoisted((): Phone => ({ user: null, client: null, readers: new Set() }));

function listen(reader: () => void) {
  phone.readers.add(reader);
  return () => phone.readers.delete(reader);
}

function setUser(user: User) {
  phone.user = user;
  phone.readers.forEach((reader) => reader());
}

vi.mock(
  'expo-secure-store',
  async () => (await import('#mobile/lib/keychain.fixture')).secureStore,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useClient: () => phone.client,
    useSession: () => ({
      serverUrl: SERVER,
      user: useSyncExternalStore(listen, () => phone.user),
      setUser,
    }),
  };
});
vi.mock('#mobile/components/page-header.component', () => ({
  PageHeader: ({ title }: { title: string }) => title,
}));
vi.mock('#mobile/components/ui', async () => ({
  ...(await import('#mobile/components/ui/states.component')),
  Screen: ({ children }: { children: ReactNode }) => children,
}));

const { default: ProfilePin } = await import('../app/(app)/profile-pin');

const ANA: User = {
  id: UserId.parse('u1'),
  username: 'Ana',
  email: 'ana@kroma.tv',
  permissions: [],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
};

function serverHolding(pin: string | null) {
  const server = { pin };
  const guarded = (code: string | undefined, next: string | null) => {
    if (server.pin !== null && code !== server.pin) {
      return Promise.reject(new KromaApiError(401, 'refused', { error: 'Wrong PIN' }));
    }
    server.pin = next;
    return Promise.resolve({ user: { ...ANA, hasPin: next !== null } });
  };
  phone.client = fakeClient({
    accounts: {
      setPin: (next, current) => guarded(current, next),
      clearPin: (current) => guarded(current, null),
      verifyPin: (code) => guarded(code, server.pin).then(() => undefined),
    },
  });
  phone.user = { ...ANA, hasPin: pin !== null };
  return server;
}

function press(label: string) {
  fireEvent.click(screen.getByText(label));
}

function enter(code: string) {
  for (const digit of code) {
    press(digit);
  }
}

const faceSwitch = () => screen.getByRole('switch');

beforeEach(resetKeychain);

describe('a profile without a PIN', () => {
  it('sets one once the same code is typed twice', async () => {
    const server = serverHolding(null);
    render(onScreen(<ProfilePin />));

    press('account.setPin');
    enter('1234');
    enter('1234');

    expect(await screen.findByText('account.profileSaved')).toBeTruthy();
    expect(server.pin).toBe('1234');
    expect(screen.getByText('account.changePin')).toBeTruthy();
  });

  it('starts the new code again when the second one differs', () => {
    const server = serverHolding(null);
    render(onScreen(<ProfilePin />));

    press('account.setPin');
    enter('1234');
    enter('9999');

    expect(screen.getByText('account.pinMismatch')).toBeTruthy();
    expect(screen.getByText('pin.setSubtitle')).toBeTruthy();
    expect(server.pin).toBeNull();
  });

  it('locks behind Face ID once the prompt is passed', async () => {
    serverHolding(null);
    render(onScreen(<ProfilePin />));

    fireEvent.click(faceSwitch());

    expect(await screen.findByText('account.profileSaved')).toBeTruthy();
    expect(faceSwitch().getAttribute('aria-checked')).toBe('true');
    expect(kept(LOCK, '1')).toBe(true);
  });

  it('stays unlocked when the prompt is refused', async () => {
    serverHolding(null);
    keychain.passes = false;
    render(onScreen(<ProfilePin />));

    fireEvent.click(faceSwitch());

    expect(await screen.findByText('account.saveFailed')).toBeTruthy();
    await waitFor(() => expect(kept(LOCK, '1')).toBe(false));
    expect(faceSwitch().getAttribute('aria-checked')).toBe('false');
  });

  it('takes the Face ID lock off without asking for anything', async () => {
    serverHolding(null);
    render(onScreen(<ProfilePin />));
    fireEvent.click(faceSwitch());
    await screen.findByText('account.profileSaved');

    fireEvent.click(faceSwitch());

    await waitFor(() => expect(kept(LOCK, '1')).toBe(false));
    expect(faceSwitch().getAttribute('aria-checked')).toBe('false');
  });

  it('keeps its first PIN behind the Face ID that already locked it', async () => {
    serverHolding(null);
    render(onScreen(<ProfilePin />));
    fireEvent.click(faceSwitch());
    await screen.findByText('account.profileSaved');

    press('account.setPin');
    enter('1234');
    enter('1234');

    await screen.findByText('account.changePin');
    await waitFor(() => expect(kept(VAULT, '1234')).toBe(true));
    expect(kept(LOCK, '1')).toBe(false);
  });
});

describe('a profile with a PIN', () => {
  it('changes it after the current one', async () => {
    const server = serverHolding('1111');
    render(onScreen(<ProfilePin />));

    press('account.changePin');
    expect(screen.getByText('pin.changeSubtitle')).toBeTruthy();
    enter('1111');
    enter('2222');
    expect(screen.getByText('pin.confirmSubtitle')).toBeTruthy();
    enter('2222');

    expect(await screen.findByText('account.profileSaved')).toBeTruthy();
    expect(server.pin).toBe('2222');
  });

  it('is back on the menu with the reason when the server refuses the change', async () => {
    const server = serverHolding('1111');
    render(onScreen(<ProfilePin />));

    press('account.changePin');
    enter('9999');
    enter('2222');
    enter('2222');

    expect(await screen.findByText('Wrong PIN')).toBeTruthy();
    expect(screen.getByText('account.changePin')).toBeTruthy();
    expect(server.pin).toBe('1111');
  });

  it('removes it with the current one, and the copy behind Face ID', async () => {
    const server = serverHolding('1111');
    keychain.entries.set(`${VAULT}https___attic.u1`, '1111');
    render(onScreen(<ProfilePin />));

    press('account.removePin');
    expect(screen.getByText('pin.clearSubtitle')).toBeTruthy();
    enter('1111');

    expect(await screen.findByText('account.setPin')).toBeTruthy();
    expect(server.pin).toBeNull();
    expect(kept(VAULT, '1111')).toBe(false);
  });

  it('asks for the current one again when it is wrong', async () => {
    serverHolding('1111');
    render(onScreen(<ProfilePin />));

    press('account.removePin');
    enter('9999');

    expect(await screen.findByText('Wrong PIN')).toBeTruthy();
    expect(screen.getByText('pin.clearSubtitle')).toBeTruthy();
    expect(screen.queryByText('•')).toBeNull();
  });

  it('takes no more digits while the server checks the code', () => {
    serverHolding('1111');
    phone.client = fakeClient({ accounts: { clearPin: () => new Promise(() => undefined) } });
    render(onScreen(<ProfilePin />));
    press('account.removePin');

    enter('1111');

    const key = screen.getByRole('button', { name: '1' });
    expect(key.getAttribute('aria-disabled')).toBe('true');
  });

  it('takes back a digit typed by mistake', async () => {
    const server = serverHolding('1111');
    render(onScreen(<ProfilePin />));
    press('account.removePin');

    enter('119');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    enter('11');

    expect(await screen.findByText('account.setPin')).toBeTruthy();
    expect(server.pin).toBeNull();
  });

  it('goes back to the menu when the entry is cancelled', () => {
    serverHolding('1111');
    render(onScreen(<ProfilePin />));

    press('account.changePin');
    enter('11');
    press('common.cancel');

    expect(screen.getByText('account.removePin')).toBeTruthy();
    expect(screen.queryByText('account.profileSaved')).toBeNull();
  });

  it('turns Face ID off and forgets the PIN behind it', async () => {
    serverHolding('1111');
    keychain.entries.set(`${VAULT}https___attic.u1`, '1111');
    render(onScreen(<ProfilePin />));
    await waitFor(() => expect(faceSwitch().getAttribute('aria-checked')).toBe('true'));

    fireEvent.click(faceSwitch());

    await waitFor(() => expect(kept(VAULT, '1111')).toBe(false));
    expect(kept(OPTED_OUT, '0')).toBe(true);
  });

  it('puts the PIN behind Face ID once it is checked', async () => {
    serverHolding('1111');
    keychain.entries.set(`${OPTED_OUT}https___attic.u1`, '0');
    render(onScreen(<ProfilePin />));

    fireEvent.click(faceSwitch());
    enter('1111');

    expect(await screen.findByText('account.profileSaved')).toBeTruthy();
    expect(kept(VAULT, '1111')).toBe(true);
    expect(kept(OPTED_OUT, '0')).toBe(false);
  });
});

it('shows nothing once the profile is signed out', () => {
  serverHolding(null);
  phone.user = null;

  const { container } = render(onScreen(<ProfilePin />));

  expect(container.textContent).toBe('');
});

it.each([
  { os: 'ios', label: 'account.biometricUnlockIos' },
  { os: 'android', label: 'account.biometricUnlock' },
] as const)('calls biometrics what $os calls them', ({ os, label }) => {
  serverHolding(null);
  vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);

  render(onScreen(<ProfilePin />));

  expect(screen.getByRole('switch', { name: label })).toBeTruthy();
});

it('offers no Face ID on a phone that has none', () => {
  serverHolding('1111');
  keychain.biometrics = false;

  render(onScreen(<ProfilePin />));

  expect(screen.queryByRole('switch')).toBeNull();
});
