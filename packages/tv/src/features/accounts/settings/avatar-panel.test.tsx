// @vitest-environment jsdom
import { type AvatarCatalogue, type User, UserId } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, layout, onScreen, wearsRing } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TvClientProvider, TvNavProvider } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { AvatarPanel } from './avatar-panel.component';
import { SettingsPanes } from './settings-panes.component';

const MAX: User = {
  id: UserId.parse('u1'),
  email: 'max@kroma.test',
  username: 'Max',
  permissions: [],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
  avatarUrl: '/api/avatars/wink.webp',
};

const drawn = (id: string) => ({ id, url: `/api/avatars/${id}.webp` });

const AVATARS: AvatarCatalogue = {
  rows: [
    { id: 'hello', avatars: [drawn('wave'), drawn('wink')] },
    { id: 'party', avatars: [drawn('disco')] },
  ],
};

const auth = vi.hoisted((): { user: User | null } => ({ user: null }));
const updateUser = vi.hoisted(() => vi.fn());

vi.mock('#tv/shared/providers/handoff-beacon', () => ({ useHandoffBeacon: () => null }));
vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: auth.user, updateUser }),
}));

const avatars = vi.fn<() => Promise<AvatarCatalogue>>();
const update = vi.fn<(patch: object) => Promise<{ user: User }>>();
const CLIENT = fakeClient({
  accounts: { avatars, update },
  media: { artwork: { resolve: (path) => path ?? null } },
});

const inputHost = createInputTestHost();

beforeEach(() => {
  auth.user = MAX;
  avatars.mockResolvedValue(AVATARS);
});

afterEach(cleanup);
afterEach(() => inputHost.clearPressGuard());
afterEach(() => vi.resetAllMocks());

async function mount() {
  inputHost.render(
    onScreen(
      <I18nProvider locale="en">
        <TvClientProvider client={CLIENT}>
          <TvNavProvider screens={stubScreens()}>
            <SettingsPanes
              header={null}
              sections={[
                [
                  {
                    kind: 'panel',
                    id: 'avatar',
                    icon: 'mood-smile',
                    label: 'account.sectionPhoto',
                    Panel: AvatarPanel,
                  },
                ],
              ]}
            />
          </TvNavProvider>
        </TvClientProvider>
      </I18nProvider>,
      { remote: true },
    ),
  );
  await act(() => Promise.resolve());
  for (const { lastElementChild: grid } of screen.queryByRole('radiogroup')?.children ?? []) {
    if (grid) {
      layout(grid, { width: 900 });
    }
  }
}

function pressOk() {
  inputHost.clearPressGuard();
  for (const kind of ['keydown', 'keyup']) {
    act(() => {
      document.dispatchEvent(new KeyboardEvent(kind, { key: 'Enter', bubbles: true }));
    });
  }
}

const avatar = (name: string) => screen.getByRole('radio', { name });
const isWorn = (name: string) => avatar(name).getAttribute('aria-checked') === 'true';

async function choose(name: string) {
  inputHost.clearPressGuard();
  await act(async () => fireEvent.click(avatar(name)));
}

describe('AvatarPanel', () => {
  it('shows nothing once nobody is signed in', async () => {
    auth.user = null;

    await mount();

    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('shows every avatar in its row, and opens on the one worn', async () => {
    await mount();
    expect(screen.getByText('Party')).toBeTruthy();
    expect(isWorn('Say hello, 2')).toBe(true);

    pressOk();

    expect(wearsRing(avatar('Say hello, 2'))).toBe(true);
  });

  it('opens on the first one for a person who wears a photo', async () => {
    auth.user = { ...MAX, avatarUrl: '/api/images/max.webp' };
    await mount();

    pressOk();

    expect(wearsRing(avatar('Say hello, 1'))).toBe(true);
  });

  it('puts the one pressed on at once and keeps it', async () => {
    const worn = { ...MAX, avatarUrl: '/api/avatars/disco.webp' };
    update.mockResolvedValue({ user: worn });
    await mount();

    await choose('Party, 1');

    expect(update).toHaveBeenCalledExactlyOnceWith({ avatar: 'disco' });
    expect(updateUser).toHaveBeenCalledExactlyOnceWith(worn);
  });

  it('checks the one pressed while the server keeps it', async () => {
    update.mockReturnValue(new Promise(() => undefined));
    await mount();

    await choose('Party, 1');

    expect(isWorn('Party, 1')).toBe(true);
  });

  it('goes back to the one worn when the server refuses, and says so', async () => {
    update.mockRejectedValue(new Error('offline'));
    await mount();

    await choose('Party, 1');

    expect(isWorn('Say hello, 2')).toBe(true);
    expect(screen.getByText("Couldn't save")).toBeTruthy();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('says the avatars are missing when the server cannot list them', async () => {
    avatars.mockRejectedValue(new Error('offline'));

    await mount();

    expect(screen.getByText('The pictures could not be loaded')).toBeTruthy();
  });
});
