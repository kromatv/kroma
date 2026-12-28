import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PinDialog } from './pin-dialog.component';
import type { PinTask } from './pin-task';

const auth = vi.hoisted(() => ({
  setPin: vi.fn(),
  clearPin: vi.fn(),
  clearPinWithPassword: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({
    client: {
      accounts: {
        setPin: auth.setPin,
        clearPin: auth.clearPin,
        clearPinWithPassword: auth.clearPinWithPassword,
      },
    },
    updateUser: auth.updateUser,
  }),
}));

function Providers({ children }: Readonly<{ children?: ReactNode }>) {
  return (
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <I18nProvider locale="en">{children}</I18nProvider>
    </KitProvider>
  );
}

const inputHost = createInputTestHost();
const onClose = vi.fn();

function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function open(task: PinTask) {
  inputHost.render(<PinDialog task={task} onClose={onClose} />, { wrapper: Providers });
}

const marked = () => document.querySelector('input')?.getAttribute('aria-invalid');

function enter(code: string) {
  const input = document.querySelector('input');
  if (!input) {
    throw new Error('no code field');
  }
  fireEvent.change(input, { target: { value: code } });
}

describe('setting a PIN', () => {
  it('asks for the code, then once more, and saves it when both match', async () => {
    auth.setPin.mockResolvedValue({ user: { hasPin: true } });
    open('set');

    expect(screen.getByText('Choose a 4-digit PIN')).toBeTruthy();
    enter('1234');
    expect(await screen.findByText('Enter it once more')).toBeTruthy();
    expect(marked()).not.toBe('true');
    enter('1234');

    await waitFor(() => expect(auth.setPin).toHaveBeenCalledWith('1234', undefined));
    expect(auth.updateUser).toHaveBeenCalledWith({ hasPin: true });
    expect(onClose).toHaveBeenCalled();
  });

  it('starts over at the new code when the second one differs, and says why', async () => {
    open('set');

    enter('1234');
    await screen.findByText('Enter it once more');
    enter('9999');

    expect(await screen.findByText("PINs don't match")).toBeTruthy();
    expect(screen.getByText('Choose a 4-digit PIN')).toBeTruthy();
    expect(marked()).toBe('true');
    expect(auth.setPin).not.toHaveBeenCalled();
  });
});

describe('changing a PIN', () => {
  it('asks for the current one first and sends it with the new one', async () => {
    auth.setPin.mockResolvedValue({ user: { hasPin: true } });
    open('change');

    expect(screen.getByText('Enter your current PIN')).toBeTruthy();
    enter('1111');
    await screen.findByText('Choose a 4-digit PIN');
    enter('2222');
    await screen.findByText('Enter it once more');
    enter('2222');

    await waitFor(() => expect(auth.setPin).toHaveBeenCalledWith('2222', '1111'));
  });
});

describe('turning the lock off', () => {
  it('needs the current PIN and nothing else', async () => {
    auth.clearPin.mockResolvedValue({ user: { hasPin: false } });
    open('remove');

    enter('1111');

    await waitFor(() => expect(auth.clearPin).toHaveBeenCalledWith('1111'));
    expect(auth.updateUser).toHaveBeenCalledWith({ hasPin: false });
    expect(onClose).toHaveBeenCalled();
  });

  it('stays open and says so when the PIN is refused', async () => {
    auth.clearPin.mockRejectedValue(new Error('nope'));
    open('remove');

    enter('1111');

    expect(await screen.findByText("Couldn't save")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('a forgotten PIN', () => {
  it('is turned off with the account password instead', async () => {
    auth.clearPinWithPassword.mockResolvedValue({ user: { hasPin: false } });
    open('remove');

    press('Forgot your PIN?');
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'secret' } });
    press('Turn off the lock');

    await waitFor(() => expect(auth.clearPinWithPassword).toHaveBeenCalledWith('secret'));
    expect(auth.updateUser).toHaveBeenCalledWith({ hasPin: false });
    expect(onClose).toHaveBeenCalled();
  });

  it('is offered only where the current PIN is asked for', async () => {
    open('set');

    expect(screen.queryByRole('button', { name: 'Forgot your PIN?' })).toBeNull();
  });

  it('keeps the lock and says why when the password is refused', async () => {
    auth.clearPinWithPassword.mockRejectedValue(new Error('nope'));
    open('change');

    press('Forgot your PIN?');
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'wrong' } });
    press('Turn off the lock');

    expect(await screen.findByText("Couldn't save")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});

const step = (name: string) => screen.queryByText(name);
const share = () => {
  const bar = screen.getByRole('progressbar');
  return Number(bar.getAttribute('aria-valuenow')) / Number(bar.getAttribute('aria-valuemax'));
};

describe('the steps of a PIN', () => {
  it('counts the codes still to enter', async () => {
    open('change');
    expect(step('Step 1 of 3')).not.toBeNull();
    expect(share()).toBeCloseTo(1 / 3, 2);

    enter('1111');

    expect(await screen.findByText('Step 2 of 3')).toBeTruthy();
    expect(share()).toBeCloseTo(2 / 3, 2);
  });

  it('counts nothing when there is one code to enter', () => {
    open('remove');

    expect(step('Step 1 of 1')).toBeNull();
  });

  it('starts over at the current PIN when the server refuses the change', async () => {
    auth.setPin.mockRejectedValue(new Error('nope'));
    open('change');
    enter('1111');
    await screen.findByText('Choose a 4-digit PIN');
    enter('2222');
    await screen.findByText('Enter it once more');

    enter('2222');

    expect(await screen.findByText("Couldn't save")).toBeTruthy();
    expect(step('Enter your current PIN')).not.toBeNull();
  });

  it('forgets what went wrong once the next code is entered', async () => {
    open('set');
    enter('1234');
    await screen.findByText('Enter it once more');
    enter('9999');
    await screen.findByText("PINs don't match");

    enter('1234');

    await waitFor(() => expect(step("PINs don't match")).toBeNull());
  });

  it('closes on its close button, but not while the PIN is being saved', async () => {
    auth.clearPin.mockReturnValue(new Promise(() => {}));
    open('remove');
    press('Close');
    expect(onClose).toHaveBeenCalledOnce();

    enter('1111');

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Close' })).toBeNull());
    expect(
      screen.getByRole('button', { name: 'Forgot your PIN?' }).getAttribute('aria-disabled'),
    ).toBe('true');
  });
});
