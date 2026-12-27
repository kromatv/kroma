import type { ActivateResult } from '@kromatv/ui';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { remembered, showPage } from '#web/features/accounts/accounts-stage.fixture';
import { pendingAnswer, press } from '#web/shared/lib/providers/page-stage.fixture';
import { PinEntry } from './pin-entry.component';

const onSubmit = vi.fn<(pin: string) => Promise<ActivateResult>>();
const onBack = vi.fn();
const onExpired = vi.fn();

const open = () =>
  showPage(
    <PinEntry
      account={remembered('ana')}
      onSubmit={onSubmit}
      onBack={onBack}
      onExpired={onExpired}
    />,
  );

const code = () => screen.getByLabelText<HTMLInputElement>('Current PIN');

const enter = (value: string) =>
  act(async () => {
    fireEvent.change(code(), { target: { value } });
  });

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  onSubmit.mockResolvedValue({ ok: true });
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('a profile behind a PIN', () => {
  it('sends the code when its last digit lands, and not before', async () => {
    await open();

    await enter('123');
    expect(onSubmit).not.toHaveBeenCalled();

    await enter('1234');
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('1234');
    expect(onExpired).not.toHaveBeenCalled();
  });

  it('says it is checking, and takes no other code meanwhile', async () => {
    const answer = pendingAnswer<ActivateResult>();
    onSubmit.mockReturnValue(answer.promise);
    await open();

    await enter('1234');

    expect(screen.getByText('Verifying…')).toBeTruthy();
    expect(code().readOnly).toBe(true);
    await enter('5678');
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('1234');
    await act(async () => answer.answer({ ok: true }));
    expect(screen.queryByText('Verifying…')).toBeNull();
  });

  it('empties the field and says a wrong PIN is wrong, until another is typed', async () => {
    onSubmit.mockResolvedValue({ ok: false, needsPin: true });
    await open();

    await enter('9999');
    expect(screen.getByText('Incorrect PIN')).toBeTruthy();
    expect(code().value).toBe('');

    await enter('1');
    expect(screen.queryByText('Incorrect PIN')).toBeNull();
  });

  it('says why in the words of the server when it gave some', async () => {
    onSubmit.mockResolvedValue({ ok: false, needsPin: true, error: 'Two tries left' });
    await open();

    await enter('9999');

    expect(screen.getByText('Two tries left')).toBeTruthy();
  });

  it('counts down a lock, then takes a code again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onSubmit.mockResolvedValue({ ok: false, needsPin: true, retryAfter: 2 });
    await open();

    await enter('9999');
    expect(screen.getByText('Try again in 2s')).toBeTruthy();
    expect(code().readOnly).toBe(true);

    await wait(1000);
    expect(screen.getByText('Try again in 1s')).toBeTruthy();

    await wait(1000);
    expect(screen.getByText('Incorrect PIN')).toBeTruthy();
    expect(code().readOnly).toBe(false);
  });

  it('asks for the password when the access is gone, which no PIN can fix', async () => {
    onSubmit.mockResolvedValue({ ok: false, needsPin: false });
    await open();

    await enter('1234');

    expect(onExpired).toHaveBeenCalledOnce();
    expect(screen.queryByText('Incorrect PIN')).toBeNull();
  });

  it('takes the code again when the server does not answer, and never as a wrong one', async () => {
    onSubmit.mockResolvedValueOnce({ ok: false, needsPin: false, unreachable: true });
    await open();

    await enter('1234');

    expect(screen.getByText(/Try again in a moment/)).toBeTruthy();
    expect(screen.queryByText('Incorrect PIN')).toBeNull();
    expect(onExpired).not.toHaveBeenCalled();
    expect(code().value).toBe('');

    await enter('1234');

    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Try again in a moment/)).toBeNull();
  });

  it('goes back to the profiles', async () => {
    await open();

    await press('Back');

    expect(onBack).toHaveBeenCalledOnce();
  });
});
