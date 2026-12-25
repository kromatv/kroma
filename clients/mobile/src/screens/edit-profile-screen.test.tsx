// @vitest-environment jsdom

import type { DeleteAccountProps } from '@kromatv/app';
import { KromaApiError } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { type Ref, useImperativeHandle, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openScreen, resetSignedInPhone } from './signed-in-phone.fixture';

type Account = Pick<User, 'username' | 'email' | 'audioLanguage' | 'subtitleLanguage'>;

const ANA: Account = {
  username: 'Ana',
  email: 'ana@kroma.tv',
  audioLanguage: null,
  subtitleLanguage: null,
};

const account = vi.hoisted(() => {
  const user: { current: Account | null } = { current: null };
  return {
    user,
    setUser: vi.fn(),
    signOut: vi.fn(),
    setAudio: vi.fn(),
    setSubtitle: vi.fn(),
    update: vi.fn(),
    changePassword: vi.fn(),
  };
});

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('expo-router', async () => (await import('./signed-in-phone.fixture')).routerStub);
vi.mock(
  'react-native-safe-area-context',
  async () => (await import('./signed-in-phone.fixture')).safeAreaStub,
);
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', async () => (await import('./signed-in-phone.fixture')).i18nStub);
vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({
    user: account.user.current,
    setUser: account.setUser,
    signOut: account.signOut,
  }),
  useClient: () => ({
    accounts: { update: account.update, changePassword: account.changePassword },
  }),
}));
vi.mock('#mobile/lib/lang-prefs.hook', () => ({
  useLangPrefs: () => ({ setAudio: account.setAudio, setSubtitle: account.setSubtitle }),
}));
vi.mock('#mobile/components/profile/profile-photo.component', () => ({
  ProfilePhoto: () => null,
}));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => ({ entries: [] }) }));
vi.mock('@kromatv/app', async (actual) => ({
  ...(await actual<typeof import('@kromatv/app')>()),
  DeleteAccount: ({ onDeleted }: DeleteAccountProps) => (
    <button type="button" onClick={onDeleted}>
      deleted
    </button>
  ),
}));

interface PickerProps {
  ref: Ref<{ present(): void; dismiss(): void }>;
  title: string;
  value?: string | null;
  offerOff?: boolean;
  onPick: (code: string | null) => void;
}

function Picker({ ref, title, value, offerOff, onPick }: Readonly<PickerProps>) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(ref, () => ({
    present: () => setOpen(true),
    dismiss: () => setOpen(false),
  }));
  return open ? (
    <div role="dialog" aria-label={title}>
      <p>{`now ${value ?? 'none'}`}</p>
      {offerOff ? <p>can be off</p> : null}
      <button type="button" onClick={() => onPick('fr')}>
        French
      </button>
    </div>
  ) : null;
}

vi.mock('#mobile/components/lang-picker-sheet.component', () => ({ LangPickerSheet: Picker }));

const { default: EditProfile } = await import('../app/(app)/edit-profile');

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const changePassword = (next: string, confirm: string) => {
  type('account.currentPassword', 'before');
  type('account.newPassword', next);
  type('account.confirmPassword', confirm);
  fireEvent.click(screen.getByText('account.updatePassword'));
};

beforeEach(() => {
  vi.resetAllMocks();
  resetSignedInPhone();
  account.user.current = ANA;
});

describe('the languages a profile plays in', () => {
  it('names the one kept for each, or that there is none', () => {
    account.user.current = { ...ANA, audioLanguage: 'fr', subtitleLanguage: null };

    openScreen(<EditProfile />);

    expect(screen.getByText('lang.fr')).toBeTruthy();
    expect(screen.getByText('account.noPreference')).toBeTruthy();
  });

  it('says that the subtitles are off, and spells a language it cannot name', () => {
    account.user.current = { ...ANA, audioLanguage: 'qqq', subtitleLanguage: 'off' };

    openScreen(<EditProfile />);

    expect(screen.getByText('QQQ')).toBeTruthy();
    expect(screen.getByText('player.subtitlesOff')).toBeTruthy();
  });

  it('keeps the audio language picked', () => {
    account.user.current = { ...ANA, audioLanguage: 'en' };
    openScreen(<EditProfile />);

    fireEvent.click(screen.getByText('account.audioLanguage'));
    const offered = screen.getByText('now en');
    fireEvent.click(screen.getByText('French'));

    expect(offered).toBeTruthy();
    expect(account.setAudio).toHaveBeenCalledWith('fr');
    expect(account.setSubtitle).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the subtitle language picked, which may also be none', () => {
    openScreen(<EditProfile />);

    fireEvent.click(screen.getByText('account.subtitleLanguage'));
    const off = screen.queryByText('can be off');
    fireEvent.click(screen.getByText('French'));

    expect(off).toBeTruthy();
    expect(account.setSubtitle).toHaveBeenCalledWith('fr');
    expect(account.setAudio).not.toHaveBeenCalled();
  });
});

describe('the name and the address of a profile', () => {
  it('saves them without the spaces around, then keeps what the server answers', async () => {
    const updated = { ...ANA, username: 'Anna' };
    account.update.mockResolvedValue({ user: updated });
    openScreen(<EditProfile />);

    type('auth.username', ' Anna ');
    fireEvent.click(screen.getByText('common.save'));

    expect(await screen.findByText('account.profileSaved')).toBeTruthy();
    expect(account.update).toHaveBeenCalledWith({ username: 'Anna', email: 'ana@kroma.tv' });
    expect(account.setUser).toHaveBeenCalledWith(updated);
  });

  it.each([
    [new KromaApiError(409, 'taken', { error: 'Name taken' }), 'Name taken'],
    [new KromaApiError(500, 'down'), 'account.saveFailed'],
  ])('says why it was not saved: %s', async (error, said) => {
    account.update.mockRejectedValue(error);
    openScreen(<EditProfile />);

    type('auth.username', 'Anna');
    fireEvent.click(screen.getByText('common.save'));

    expect(await screen.findByText(said)).toBeTruthy();
    expect(account.setUser).not.toHaveBeenCalled();
  });
});

describe('the password of a profile', () => {
  it('changes it and empties the fields', async () => {
    openScreen(<EditProfile />);

    changePassword('ever after', 'ever after');

    expect(await screen.findByText('account.profileSaved')).toBeTruthy();
    expect(account.changePassword).toHaveBeenCalledWith('before', 'ever after');
    await waitFor(() => expect(screen.queryByDisplayValue('ever after')).toBeNull());
  });

  it('asks for the same one twice before it changes anything', () => {
    openScreen(<EditProfile />);

    changePassword('ever after', 'ever afther');

    expect(screen.getByText('account.passwordMismatch')).toBeTruthy();
    expect(account.changePassword).not.toHaveBeenCalled();
  });

  it('is not sent while it is shorter than the server takes', () => {
    openScreen(<EditProfile />);

    changePassword('seven c', 'seven c');

    expect(account.changePassword).not.toHaveBeenCalled();
  });

  it('says why the server refused it', async () => {
    const refusal = new KromaApiError(401, 'failed (401)', { error: 'Wrong current password' });
    account.changePassword.mockRejectedValue(refusal);
    openScreen(<EditProfile />);

    changePassword('ever after', 'ever after');

    expect(await screen.findByText('Wrong current password')).toBeTruthy();
  });

  it('says it was not saved when the server gave no reason', async () => {
    account.changePassword.mockRejectedValue(new Error('offline'));
    openScreen(<EditProfile />);

    changePassword('ever after', 'ever after');

    expect(await screen.findByText('account.saveFailed')).toBeTruthy();
  });
});

describe('the end of a profile', () => {
  it('signs the phone out once the account is deleted', async () => {
    openScreen(<EditProfile />);

    fireEvent.click(screen.getByText('deleted'));

    await waitFor(() => expect(account.signOut).toHaveBeenCalledTimes(1));
  });
});
