import { AVATARS } from '@kromatv/app/test';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { person, press, type } from '#web/shared/lib/providers/page-stage.fixture';
import { visitRoute } from './-route-stage.fixture';
import { Route } from './welcome';

const update = vi.fn();
const uploadAvatar = vi.fn();
const updateUser = vi.fn<AuthValue['updateUser']>();

const LEA = person('lea');

function arrive(at = '/welcome', auth: Partial<AuthValue> = { user: LEA, ready: true }) {
  return visitRoute(Route, {
    path: '/welcome',
    at,
    client: { accounts: { update, uploadAvatar } },
    auth: { updateUser, ...auth },
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', async () => Response.json(AVATARS));
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('the welcome route', () => {
  it('leads to the page the person was on, once they keep their name', async () => {
    const router = await arrive('/welcome?redirect=%2Fmovies%3Fsort%3Drecent');

    await press('Continue');

    expect(router.state.location.href).toBe('/movies?sort=recent');
    expect(update).not.toHaveBeenCalled();
  });

  it('leads home from an address outside KROMA', async () => {
    const router = await arrive('/welcome?redirect=%2F%2Fevil.test');

    await press('Continue');

    expect(router.state.location.href).toBe('/');
  });

  it('keeps the session in step with a name the server saved', async () => {
    update.mockResolvedValue({ user: { ...LEA, username: 'Léa' } });
    await arrive();

    type('Username', 'Léa');
    await press('Continue');

    expect(update).toHaveBeenCalledExactlyOnceWith({ username: 'Léa' });
    expect(updateUser).toHaveBeenCalledExactlyOnceWith({ username: 'Léa' });
  });

  it('sends a visitor with no session to the sign-in screen', async () => {
    const router = await arrive('/welcome', { user: null, ready: true });

    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByText('Your account is ready')).toBeNull();
  });

  it('sends a photo picked from the files of the device', async () => {
    const photo = new File(['me'], 'me.png', { type: 'image/png' });
    const chooser = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      Object.defineProperty(this, 'files', { value: [photo] });
      fireEvent.change(this);
    });
    uploadAvatar.mockResolvedValue({ avatarUrl: '/avatars/lea.png' });
    await arrive();

    await press('Change photo');
    await press('Use my own photo');
    await act(async () => undefined);

    expect(chooser).toHaveBeenCalledOnce();
    expect(uploadAvatar).toHaveBeenCalledExactlyOnceWith(photo);
    expect(updateUser).toHaveBeenCalledExactlyOnceWith({ avatarUrl: '/avatars/lea.png' });
  });
});
