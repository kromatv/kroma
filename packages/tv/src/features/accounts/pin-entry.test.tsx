// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EnvProvider } from '#tv/shared/providers/env';
import { PinEntry } from './pin-entry.component';

const host = createInputTestHost();
const onSubmit = vi.fn<(pin: string) => Promise<MessageKey | undefined>>();

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

async function type(...keys: string[]) {
  for (const name of keys) {
    host.clearPressGuard();
    fireEvent.click(screen.getByRole('button', { name }));
  }
  await settle();
}

const dial = (pin: string) => type(...pin.split(''));

const lockout = (body: unknown) => new KromaApiError(429, 'slow down', body);

const show = (ui: ReactElement) => host.render(onScreen(ui, { remote: true }));

const entry = <PinEntry label="PIN" onSubmit={onSubmit} wrongKey="auth.pinIncorrect" />;

beforeEach(() => {
  vi.useFakeTimers();
  onSubmit.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('PinEntry', () => {
  beforeEach(() => void show(entry));

  it('waits for the fourth digit', async () => {
    await dial('123');

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits on the fourth digit', async () => {
    await dial('1234');

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('1234');
  });

  it('takes the last digit back on Delete', async () => {
    await dial('129');

    await type('Delete');
    await dial('34');

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('1234');
  });

  it('says it is verifying and takes no digit until the answer', async () => {
    onSubmit.mockReturnValue(new Promise(() => undefined));
    await dial('1234');

    await dial('5678');

    expect(screen.getByText('Verifying…')).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('starts over after an answer', async () => {
    await dial('1234');

    await dial('5678');

    expect(onSubmit).toHaveBeenLastCalledWith('5678');
  });

  it('shows the refusal it is given', async () => {
    onSubmit.mockResolvedValue('pin.mismatch');

    await dial('1234');

    expect(screen.getByText("PINs don't match")).toBeTruthy();
  });

  it('shows any other failure as a wrong PIN', async () => {
    onSubmit.mockRejectedValue(new Error('no'));

    await dial('1234');

    expect(screen.getByText('Incorrect PIN')).toBeTruthy();
  });

  it('clears the refusal on the next digit', async () => {
    onSubmit.mockResolvedValue('pin.mismatch');
    await dial('1234');

    await type('5');

    expect(screen.queryByText("PINs don't match")).toBeNull();
  });

  it('says how long to wait after too many tries', async () => {
    onSubmit.mockRejectedValue(lockout({ retryAfter: 3 }));

    await dial('1234');

    expect(screen.getByText('Try again in 3s')).toBeTruthy();
  });

  it('counts the wait down and takes no digit meanwhile', async () => {
    onSubmit.mockRejectedValue(lockout({ retryAfter: 3 }));
    await dial('1234');

    await settle(1000);
    await dial('5678');

    expect(screen.getByText('Try again in 2s')).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('takes a PIN again once the wait is over', async () => {
    onSubmit.mockRejectedValueOnce(lockout({ retryAfter: 2 }));
    await dial('1234');

    await settle(1000);
    await settle(1000);
    await dial('5678');

    expect(onSubmit).toHaveBeenLastCalledWith('5678');
  });

  it('waits half a minute when the server does not say how long', async () => {
    onSubmit.mockRejectedValue(lockout(undefined));

    await dial('1234');

    expect(screen.getByText('Try again in 30s')).toBeTruthy();
  });
});

describe('PinEntry where a keyboard is attached', () => {
  it('takes the digits typed on it', async () => {
    show(
      <EnvProvider platform="TV" overrides={{ physicalKeyboard: true }}>
        {entry}
      </EnvProvider>,
    );

    for (const key of '1234') {
      fireEvent.keyDown(screen.getByRole('button', { name: '1' }), { key });
    }
    await settle();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('1234');
  });
});
