// @vitest-environment jsdom

import { AvatarServer, layAvatarsOut } from '@kromatv/app/test';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Person {
  id: string;
  username: string;
  avatarUrl: string | null;
}

const app = vi.hoisted((): { user: Person | null } => ({ user: null }));
const pickImage = vi.hoisted(() => vi.fn<(options: object) => Promise<Blob | null>>());
const uploadAvatar = vi.hoisted(() => vi.fn<(photo: Blob) => Promise<{ avatarUrl: string }>>());
const update = vi.hoisted(() => vi.fn<(patch: object) => Promise<{ user: Person }>>());
const setUser = vi.hoisted(() => vi.fn());

vi.mock('#mobile/lib/device-files', () => ({ pickImage }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    accounts: { uploadAvatar, update },
    media: { artwork: { resolve: (path?: string | null) => path ?? null } },
  }),
  useSession: () => ({ user: app.user, setUser }),
}));

const { ProfilePhoto } = await import('./profile-photo.component');

const LEO = { id: 'leo', username: 'leo', avatarUrl: null };
const PHOTO = new Blob(['photo']);

const inputHost = createInputTestHost();

function open(user: Person | null = LEO) {
  app.user = user;
  inputHost.render(
    <AvatarServer>
      <I18nProvider locale="en">
        <ProfilePhoto />
      </I18nProvider>
    </AvatarServer>,
  );
}

async function press(name: string, role = 'button') {
  inputHost.clearPressGuard();
  await act(async () => fireEvent.click(screen.getByRole(role, { name })));
}

async function pickOwnPhoto() {
  await press('account.changePhoto');
  await press('Use my own photo');
}

afterEach(() => {
  cleanup();
  pickImage.mockReset();
  uploadAvatar.mockReset();
  update.mockReset();
  setUser.mockClear();
});

describe('ProfilePhoto', () => {
  it('sends the square picked and shows it on the person', async () => {
    pickImage.mockResolvedValue(PHOTO);
    uploadAvatar.mockResolvedValue({ avatarUrl: '/avatars/leo.jpg' });
    open();

    await pickOwnPhoto();

    expect(pickImage).toHaveBeenCalledExactlyOnceWith({ allowsEditing: true, aspect: [1, 1] });
    expect(uploadAvatar).toHaveBeenCalledExactlyOnceWith(PHOTO);
    expect(setUser).toHaveBeenCalledExactlyOnceWith({ ...LEO, avatarUrl: '/avatars/leo.jpg' });
  });

  it('sends nothing when no photo is picked, and leaves the avatars up', async () => {
    pickImage.mockResolvedValue(null);
    open();

    await pickOwnPhoto();

    expect(uploadAvatar).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Use my own photo' })).toBeTruthy();
  });

  it('says a photo did not go through, until the next try', async () => {
    pickImage.mockResolvedValue(PHOTO);
    uploadAvatar.mockRejectedValueOnce(new Error('413'));
    uploadAvatar.mockResolvedValueOnce({ avatarUrl: '/avatars/leo.jpg' });
    open();

    await pickOwnPhoto();
    const said = screen.queryByText('account.avatarFailed');
    await pickOwnPhoto();

    expect(said).toBeTruthy();
    expect(screen.queryByText('account.avatarFailed')).toBeNull();
    expect(setUser).toHaveBeenCalledOnce();
  });

  it('takes no other press while one is on its way', async () => {
    pickImage.mockResolvedValue(PHOTO);
    uploadAvatar.mockReturnValue(new Promise(() => undefined));
    open();

    await pickOwnPhoto();
    await press('account.changePhoto');

    expect(document.querySelector('.tabler-icon-camera')).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('makes nobody up when nobody is signed in', async () => {
    open(null);

    await press('account.changePhoto');

    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('wears the avatar picked, and puts the others away', async () => {
    const worn = { ...LEO, avatarUrl: '/api/avatars/wave.webp' };
    update.mockResolvedValue({ user: worn });
    open();
    await press('account.changePhoto');
    await layAvatarsOut();

    await press('Say hello, 1', 'radio');
    await press('Save');

    expect(update).toHaveBeenCalledExactlyOnceWith({ avatar: 'wave' });
    expect(setUser).toHaveBeenCalledExactlyOnceWith(worn);
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});
