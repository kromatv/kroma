// @vitest-environment jsdom
import { KromaApiError } from '@kromatv/client';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, onScreen, wearsRing } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { TvNavProvider } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { PinPanel } from './pin-panel.component';
import { SettingsPanes } from './settings-panes.component';

interface State {
  user: { id: string; username: string; hasPin: boolean } | null;
  setPin: Mock;
  clearPin: Mock;
  updateUser: Mock;
}

const MAX = { id: 'u1', username: 'Max', hasPin: false };

const state: State = vi.hoisted(() => ({
  user: null,
  setPin: vi.fn(),
  clearPin: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock('#tv/shared/providers/handoff-beacon', () => ({ useHandoffBeacon: () => null }));
vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: state.user, updateUser: state.updateUser }),
}));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({
    client: { accounts: { setPin: state.setPin, clearPin: state.clearPin } },
  }),
}));

const inputHost = createInputTestHost();

beforeEach(() => {
  state.user = MAX;
});

afterEach(cleanup);
afterEach(() => inputHost.clearPressGuard());
afterEach(() => vi.clearAllMocks());

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  inputHost.clearPressGuard();
}

async function digits(code: string) {
  for (const name of code) {
    fireEvent.click(screen.getByRole('button', { name }));
  }
  await act(() => Promise.resolve());
}

function mount() {
  inputHost.render(
    onScreen(
      <I18nProvider locale="en">
        <TvNavProvider screens={stubScreens()}>
          <SettingsPanes
            header={null}
            sections={[
              [
                {
                  kind: 'panel',
                  id: 'pin',
                  icon: 'lock',
                  label: 'profileMenu.pin',
                  Panel: PinPanel,
                },
              ],
            ]}
          />
        </TvNavProvider>
      </I18nProvider>,
      { remote: true },
    ),
  );
}

describe('PinPanel', () => {
  it('shows nothing once nobody is signed in', () => {
    state.user = null;

    mount();

    expect(screen.queryByText('Set a PIN')).toBeNull();
  });

  it('sets a PIN inside the pane after asking for it twice', async () => {
    state.setPin.mockResolvedValue({ user: { ...MAX, hasPin: true } });
    mount();
    expect(screen.getByText('Set a PIN')).toBeTruthy();

    press('ArrowRight');
    press('Enter');
    expect(screen.getByText('Choose a 4 digit PIN')).toBeTruthy();
    await digits('1234');
    expect(screen.getByText('Enter the PIN again')).toBeTruthy();
    await digits('1234');

    expect(state.setPin).toHaveBeenCalledWith('1234', undefined);
    expect(state.updateUser).toHaveBeenCalledOnce();
    expect(wearsRing(screen.getByRole('button', { name: 'Set a PIN' }))).toBe(true);
  });

  it('leaves the keypad for the left row on Back without saving anything', () => {
    mount();
    press('ArrowRight');
    press('Enter');
    expect(wearsRing(screen.getByRole('button', { name: '1' }))).toBe(true);

    press('Escape');

    expect(screen.queryByRole('button', { name: '1' })).toBeNull();
    expect(screen.getByText('Set a PIN')).toBeTruthy();
    expect(wearsRing(screen.getByRole('button', { name: /^PIN/ }))).toBe(true);
    expect(state.setPin).not.toHaveBeenCalled();
  });
});

const refused = (status: number, body?: unknown) => new KromaApiError(status, 'no', body);

function choose(action: 'Change PIN' | 'Remove PIN') {
  state.user = { ...MAX, hasPin: true };
  mount();
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name: action }));
  inputHost.clearPressGuard();
}

describe('a profile that has a PIN', () => {
  const answered = { user: { ...MAX, hasPin: true } };
  it('changes it after asking for the current one', async () => {
    state.setPin.mockResolvedValue(answered);
    choose('Change PIN');

    await digits('1111');
    await digits('2222');
    await digits('2222');

    expect(state.setPin).toHaveBeenCalledExactlyOnceWith('2222', '1111');
    expect(state.updateUser).toHaveBeenCalledExactlyOnceWith(answered.user);
    expect(wearsRing(screen.getByRole('button', { name: 'Change PIN' }))).toBe(true);
  });

  it('starts over from the current one when the server refuses it', async () => {
    state.setPin.mockRejectedValue(refused(401));
    choose('Change PIN');

    await digits('1111');
    await digits('2222');
    await digits('2222');

    expect(screen.getByText('Current PIN is incorrect')).toBeTruthy();
    expect(screen.getByText('Enter your current PIN')).toBeTruthy();
    expect(state.updateUser).not.toHaveBeenCalled();
  });

  it('asks for the new one again when the two do not match', async () => {
    state.setPin.mockResolvedValue(answered);
    choose('Change PIN');
    await digits('1111');

    await digits('2222');
    await digits('3333');

    expect(screen.getByText("PINs don't match")).toBeTruthy();
    expect(screen.getByText('Choose a 4 digit PIN')).toBeTruthy();
    await digits('2222');
    await digits('2222');
    expect(state.setPin).toHaveBeenCalledExactlyOnceWith('2222', '1111');
  });

  it('waits on the last step after too many tries', async () => {
    state.setPin.mockRejectedValue(refused(429, { retryAfter: 12 }));
    choose('Change PIN');

    await digits('1111');
    await digits('2222');
    await digits('2222');

    expect(screen.getByText('Try again in 12s')).toBeTruthy();
    expect(screen.getByText('Enter the PIN again')).toBeTruthy();
  });

  it('removes it with the current one', async () => {
    state.clearPin.mockResolvedValue({ user: MAX });
    choose('Remove PIN');
    expect(screen.getByText('Enter your PIN to remove it')).toBeTruthy();

    await digits('1111');

    expect(state.clearPin).toHaveBeenCalledExactlyOnceWith('1111');
    expect(state.updateUser).toHaveBeenCalledExactlyOnceWith(MAX);
    expect(wearsRing(screen.getByRole('button', { name: 'Change PIN' }))).toBe(true);
  });

  it('is kept when the PIN given to remove it is wrong', async () => {
    state.clearPin.mockRejectedValue(refused(401));
    choose('Remove PIN');

    await digits('1111');

    expect(screen.getByText('Current PIN is incorrect')).toBeTruthy();
    expect(state.updateUser).not.toHaveBeenCalled();
  });
});

describe('a first PIN', () => {
  it('is asked again when the server refuses it', async () => {
    state.setPin.mockRejectedValue(new KromaApiError(400, 'no'));
    mount();
    press('ArrowRight');
    press('Enter');

    await digits('1234');
    await digits('1234');

    expect(screen.getByText('PIN must be 4 digits')).toBeTruthy();
    expect(state.updateUser).not.toHaveBeenCalled();
  });
});
