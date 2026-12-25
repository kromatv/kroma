// @vitest-environment jsdom

import { AvatarServer, layAvatarsOut } from '@kromatv/app/test';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { EditUserModal } from './users-edit-modal.component';
import { member } from './users.fixture';

const { render, clearPressGuard } = createInputTestHost();

const LEO = { username: 'Léo', email: null, kids: true, avatarUrl: '/api/avatars/wink.webp' };

const saved = vi.fn<(patch: unknown) => Response>();

function edit(fields: Parameters<typeof member>[0]): Promise<boolean> {
  saved.mockReturnValue(new Response(null, { status: 204 }));
  const client = answeringClient({ 'PATCH /admin/users/u1': saved });
  render(
    <AvatarServer>
      <ConsoleStage client={client}>
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          {onScreen(<EditUserModal />)}
        </KitProvider>
      </ConsoleStage>
    </AvatarServer>,
  );
  let changed: Promise<boolean> = Promise.resolve(false);
  act(() => {
    changed = EditUserModal.call({ user: member(fields) });
  });
  return changed;
}

async function press(name: string, role = 'button') {
  clearPressGuard();
  const last = screen.getAllByRole(role, { name }).at(-1);
  await act(async () => last && fireEvent.click(last));
}

async function pick(name: string) {
  await press('Choose an avatar');
  await layAvatarsOut();
  await press(name, 'radio');
  await press('Save');
}

const pictures = () =>
  [...document.querySelectorAll('img')].map(({ src }) => new URL(src).pathname);

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('the avatar of a Kids profile', () => {
  it('is the one it wears until an admin picks another', async () => {
    void edit(LEO);

    expect(pictures()).toEqual(['/api/avatars/wink.webp']);

    await pick('Party, 1');

    await waitFor(() => expect(pictures()).toEqual(['/api/avatars/disco.webp']));
    expect(saved).not.toHaveBeenCalled();
  });

  it('is sent with the rest of the changes', async () => {
    const changed = edit(LEO);
    await pick('Party, 1');

    await press('Save');

    await expect(changed).resolves.toBe(true);
    expect(saved).toHaveBeenCalledExactlyOnceWith({
      username: 'Léo',
      permissions: ['playback'],
      libraries: null,
      avatar: 'disco',
    });
  });

  it('is left out of a save that picked none', async () => {
    const changed = edit(LEO);

    await press('Save');

    await expect(changed).resolves.toBe(true);
    expect(saved).toHaveBeenCalledExactlyOnceWith({
      username: 'Léo',
      permissions: ['playback'],
      libraries: null,
    });
  });

  it('is never a photo', async () => {
    void edit(LEO);

    await press('Choose an avatar');

    expect(screen.queryByRole('button', { name: 'Use my own photo' })).toBeNull();
  });
});

describe('the picture of an account a person signs in to', () => {
  it('is not for an admin to change', () => {
    void edit({ avatarUrl: '/api/avatars/wink.webp' });

    expect(screen.queryByRole('button', { name: 'Choose an avatar' })).toBeNull();
  });
});
