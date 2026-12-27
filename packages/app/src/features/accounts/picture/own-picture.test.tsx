import { signedInUser } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AVATARS,
  AvatarServer,
  layAvatarsOut,
} from '#app/features/accounts/avatar/avatars.fixture';
import { OwnPicture } from './own-picture.component';
import type { OwnPictureProps } from './use-own-picture.hook';

const LEO = signedInUser({ id: 'leo', username: 'leo', avatarUrl: null });
const PHOTO = new Blob(['photo'], { type: 'image/png' });

const pickPhoto = vi.fn<OwnPictureProps['pickPhoto']>();
const onChange = vi.fn<OwnPictureProps['onChange']>();
const uploaded = vi.fn<() => Response | Promise<Response>>();
const patched = vi.fn<(body: unknown) => Response>();

const inputHost = createInputTestHost();

async function answer(request: Request) {
  if (request.method === 'PATCH') {
    return patched(await request.json());
  }
  return request.url.endsWith('/users/avatar') ? uploaded() : Response.json(AVATARS);
}

function open() {
  inputHost.render(
    <AvatarServer answer={answer}>
      <I18nProvider locale="en">
        <OwnPicture user={LEO} pickPhoto={pickPhoto} onChange={onChange} />
      </I18nProvider>
    </AvatarServer>,
  );
}

async function press(name: string, role = 'button') {
  inputHost.clearPressGuard();
  await act(async () => fireEvent.click(screen.getByRole(role, { name })));
}

async function pickOwnPhoto() {
  await press('Change photo');
  await press('Use my own photo');
}

afterEach(() => {
  vi.resetAllMocks();
});

describe('the picture of the account signed in', () => {
  it('becomes the photo picked, once the server has it', async () => {
    pickPhoto.mockResolvedValue(PHOTO);
    uploaded.mockReturnValue(Response.json({ avatarUrl: '/avatars/leo.jpg' }));
    open();

    await pickOwnPhoto();

    await vi.waitFor(() =>
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ avatarUrl: '/avatars/leo.jpg' }),
    );
  });

  it('stays as it is when no photo is picked, with the avatars still up', async () => {
    pickPhoto.mockResolvedValue(null);
    open();

    await pickOwnPhoto();

    expect(uploaded).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Use my own photo' })).toBeTruthy();
  });

  it('says a photo did not go through, until the next try', async () => {
    pickPhoto.mockResolvedValue(PHOTO);
    uploaded.mockReturnValueOnce(Response.json({ error: 'too large' }, { status: 413 }));
    uploaded.mockReturnValueOnce(Response.json({ avatarUrl: '/avatars/leo.jpg' }));
    open();

    await pickOwnPhoto();
    const said = await screen.findByRole('alert');
    await pickOwnPhoto();

    expect(said.textContent).toBe('Image upload failed');
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledOnce());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('takes no other press while a photo is on its way', async () => {
    pickPhoto.mockResolvedValue(PHOTO);
    uploaded.mockReturnValue(new Promise(() => undefined));
    open();

    await pickOwnPhoto();
    await press('Change photo');

    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('becomes the avatar picked, and puts the others away', async () => {
    const avatarUrl = '/api/avatars/wave.webp';
    patched.mockReturnValue(Response.json({ user: { ...LEO, avatarUrl } }));
    open();
    await press('Change photo');
    await layAvatarsOut();

    await press('Say hello, 1', 'radio');
    await press('Save');

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledExactlyOnceWith({ avatarUrl }));
    expect(patched).toHaveBeenCalledExactlyOnceWith({ avatar: 'wave' });
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});
