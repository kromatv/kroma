// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Person {
  username: string;
  avatarUrl: string | null;
}

const app = vi.hoisted((): { user: Person | null } => ({ user: null }));
const pickImage = vi.hoisted(() => vi.fn<(options: object) => Promise<Blob | null>>());
const uploadAvatar = vi.hoisted(() => vi.fn<(photo: Blob) => Promise<{ avatarUrl: string }>>());
const setUser = vi.hoisted(() => vi.fn());

vi.mock('#mobile/lib/device-files', () => ({ pickImage }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    accounts: { uploadAvatar },
    media: { artwork: { resolve: (path?: string | null) => path ?? null } },
  }),
  useSession: () => ({ user: app.user, setUser }),
}));

const { ProfilePhoto } = await import('./profile-photo.component');

const LEO = { username: 'leo', avatarUrl: null };
const PHOTO = new Blob(['photo']);

function open(user: Person | null = LEO) {
  app.user = user;
  render(<ProfilePhoto />);
}

const press = () =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: 'account.changePhoto' })));

afterEach(() => {
  cleanup();
  pickImage.mockReset();
  uploadAvatar.mockReset();
  setUser.mockClear();
});

describe('ProfilePhoto', () => {
  it('sends the square picked and shows it on the person', async () => {
    pickImage.mockResolvedValue(PHOTO);
    uploadAvatar.mockResolvedValue({ avatarUrl: '/avatars/leo.jpg' });
    open();

    await press();

    expect(pickImage).toHaveBeenCalledExactlyOnceWith({ allowsEditing: true, aspect: [1, 1] });
    expect(uploadAvatar).toHaveBeenCalledExactlyOnceWith(PHOTO);
    expect(setUser).toHaveBeenCalledExactlyOnceWith({ ...LEO, avatarUrl: '/avatars/leo.jpg' });
  });

  it('sends nothing when no photo is picked', async () => {
    pickImage.mockResolvedValue(null);
    open();

    await press();

    expect(uploadAvatar).not.toHaveBeenCalled();
  });

  it('says a photo did not go through, until the next try', async () => {
    pickImage.mockResolvedValue(PHOTO);
    uploadAvatar.mockRejectedValueOnce(new Error('413'));
    uploadAvatar.mockResolvedValueOnce({ avatarUrl: '/avatars/leo.jpg' });
    open();

    await press();
    const said = screen.queryByText('account.avatarFailed');
    await press();

    expect(said).toBeTruthy();
    expect(screen.queryByText('account.avatarFailed')).toBeNull();
    expect(setUser).toHaveBeenCalledOnce();
  });

  it('takes no other press while one is on its way', async () => {
    pickImage.mockResolvedValue(PHOTO);
    uploadAvatar.mockReturnValue(new Promise(() => undefined));
    open();

    await press();
    await press();

    expect(document.querySelector('.tabler-icon-camera')).toBeNull();
    expect(pickImage).toHaveBeenCalledOnce();
  });

  it('makes nobody up when nobody is signed in', async () => {
    pickImage.mockResolvedValue(PHOTO);
    uploadAvatar.mockResolvedValue({ avatarUrl: '/avatars/leo.jpg' });
    open(null);

    await press();

    expect(setUser).not.toHaveBeenCalled();
  });
});
