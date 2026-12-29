import { AvatarServer, layAvatarsOut } from '@kromatv/app/test';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountHeader } from './account-header.component';

const ADA = vi.hoisted(() => ({
  id: 'u1',
  username: 'Ada Lovelace',
  email: 'ada@kroma.test',
  avatarUrl: null,
  createdAt: '2026-01-15T10:00:00Z',
}));

const auth = vi.hoisted(() => {
  const user: { current: object | null } = { current: null };
  return {
    uploadAvatar: vi.fn(),
    update: vi.fn(),
    updateUser: vi.fn(),
    logout: vi.fn(),
    user,
  };
});

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({
    user: auth.user.current,
    client: { accounts: { uploadAvatar: auth.uploadAvatar, update: auth.update } },
    updateUser: auth.updateUser,
    logout: auth.logout,
  }),
}));

function Providers({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <AvatarServer>
        <I18nProvider locale="en">{onScreen(<>{children}</>)}</I18nProvider>
      </AvatarServer>
    </KitProvider>
  );
}

const inputHost = createInputTestHost();
const PHOTO_URL = 'blob:http://localhost/picked';
const PICKED = new File(['original'], 'me.jpg', { type: 'image/jpeg' });

function pick(file: File | undefined) {
  const input = document.querySelector('input[type="file"]');
  if (!input) {
    throw new Error('no file input');
  }
  fireEvent.change(input, { target: { files: file ? [file] : [] } });
}

const createObjectURL = vi.fn(() => PHOTO_URL);
const revokeObjectURL = vi.fn();

beforeEach(() => {
  auth.user.current = ADA;
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
});

describe('changing the account photo', () => {
  it('is titled by the name of the account', () => {
    inputHost.render(<AccountHeader />, { wrapper: Providers });

    expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeTruthy();
  });

  it('opens the picked photo to be framed rather than uploading it as it is', () => {
    inputHost.render(<AccountHeader />, { wrapper: Providers });

    pick(PICKED);

    expect(screen.getByRole('button', { name: 'Move the photo' })).toBeTruthy();
    expect(createObjectURL).toHaveBeenCalledWith(PICKED);
    expect(auth.uploadAvatar).not.toHaveBeenCalled();
  });

  it('lets go of the photo when the framing is cancelled', () => {
    inputHost.render(<AccountHeader />, { wrapper: Providers });
    pick(PICKED);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('button', { name: 'Move the photo' })).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledWith(PHOTO_URL);
  });

  it('opens nothing when the picker is dismissed', () => {
    inputHost.render(<AccountHeader />, { wrapper: Providers });

    pick(undefined);

    expect(screen.queryByRole('button', { name: 'Move the photo' })).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});

describe('who the account is', () => {
  it('names them, and says since when', () => {
    inputHost.render(<AccountHeader />, { wrapper: Providers });

    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
    expect(screen.getByText('ada@kroma.test')).toBeTruthy();
    expect(screen.getByText('Member since January 2026')).toBeTruthy();
  });

  it('leaves out a date the server did not give', () => {
    auth.user.current = { ...ADA, createdAt: '' };

    inputHost.render(<AccountHeader />, { wrapper: Providers });

    expect(screen.queryByText(/^Member since/)).toBeNull();
  });

  it('draws nothing for a signed-out visitor', () => {
    auth.user.current = null;

    inputHost.render(<AccountHeader />, { wrapper: Providers });

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('signs out', () => {
    inputHost.render(<AccountHeader />, { wrapper: Providers });

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(auth.logout).toHaveBeenCalledOnce();
  });
});

async function press(name: string, role = 'button') {
  inputHost.clearPressGuard();
  await act(async () => fireEvent.click(screen.getByRole(role, { name })));
}

async function chooseAvatar() {
  inputHost.render(<AccountHeader />, { wrapper: Providers });
  await press('Change photo');
  await layAvatarsOut();
}

describe('wearing an avatar of the server', () => {
  it('keeps the one picked and shows it on the account', async () => {
    auth.update.mockResolvedValue({ user: { ...ADA, avatarUrl: '/api/avatars/wave.webp' } });
    await chooseAvatar();

    await press('Say hello, 1', 'radio');
    await press('Save');

    expect(auth.update).toHaveBeenCalledExactlyOnceWith({ avatar: 'wave' });
    expect(auth.updateUser).toHaveBeenCalledExactlyOnceWith({
      avatarUrl: '/api/avatars/wave.webp',
    });
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('asks the browser for a photo instead, and puts the avatars away once there is one', async () => {
    await chooseAvatar();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    const asked = vi.spyOn(input ?? document.body, 'click');

    await press('Use my own photo');
    pick(PICKED);

    expect(asked).toHaveBeenCalledOnce();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByRole('button', { name: 'Move the photo' })).toBeTruthy();
  });
});
