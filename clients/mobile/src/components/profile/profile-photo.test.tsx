import { AvatarServer } from '@kromatv/app/test';
import { signedInUser } from '@kromatv/client/test';
import type { User } from '@kromatv/client/accounts';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted((): { user: User | null } => ({ user: null }));
const pickPortrait = vi.hoisted(() => vi.fn<() => Promise<Blob | null>>());
const setUser = vi.hoisted(() => vi.fn());

vi.mock('#mobile/lib/device-files', () => ({ pickPortrait }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => ({ user: app.user, setUser }) }));

const { ProfilePhoto } = await import('./profile-photo.component');

const LEO = signedInUser({ id: 'leo', username: 'leo', avatarUrl: null });

const inputHost = createInputTestHost();

function open(user: User | null = LEO) {
  app.user = user;
  inputHost.render(
    <AvatarServer answer={() => Response.json({ avatarUrl: '/avatars/leo.jpg' })}>
      <I18nProvider locale="en">
        <ProfilePhoto />
      </I18nProvider>
    </AvatarServer>,
  );
}

async function press(name: string) {
  inputHost.clearPressGuard();
  await act(async () => fireEvent.click(screen.getByRole('button', { name })));
}

afterEach(() => {
  vi.resetAllMocks();
});

describe('ProfilePhoto', () => {
  it('shows the photo picked on the person signed in', async () => {
    pickPortrait.mockResolvedValue(new Blob(['photo']));
    open();

    await press('Change photo');
    await press('Use my own photo');

    await vi.waitFor(() =>
      expect(setUser).toHaveBeenCalledExactlyOnceWith({ ...LEO, avatarUrl: '/avatars/leo.jpg' }),
    );
  });

  it('makes nobody up when nobody is signed in', () => {
    open(null);

    expect(screen.queryByRole('button')).toBeNull();
  });
});
