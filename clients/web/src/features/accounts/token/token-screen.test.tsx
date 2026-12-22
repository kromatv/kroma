// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pendingAnswer, press } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from '../accounts-stage.fixture';
import { TokenScreen } from './token-screen.component';
import type { TokenCheck } from './use-token-check.hook';
import { useTokenLink } from './use-token-link.hook';

const COPY = {
  invalidTitle: 'Invalid link',
  invalidDesc: 'Ask for a new one.',
  doneTitle: 'Address confirmed',
  doneDesc: 'You can sign in.',
  title: 'Confirm your address',
  submit: 'Confirm',
};

const check = vi.fn<(token: string) => Promise<TokenCheck>>();
const redeem = vi.fn<() => Promise<void>>();

interface PageProps {
  token?: string;
  disabled?: boolean;
}

function Page({ token, disabled }: Readonly<PageProps>) {
  const link = useTokenLink(token, (asked) => check(asked));
  return (
    <TokenScreen
      status={link.status}
      username={link.username}
      error={link.error}
      busy={link.busy}
      disabled={disabled}
      copy={COPY}
      onSubmit={() => void link.run(redeem, 'Confirmation failed')}
    >
      <p>a field</p>
    </TokenScreen>
  );
}

function TwoLinks() {
  const [token, setToken] = useState('first');
  return (
    <>
      <button type="button" onClick={() => setToken('second')}>
        Other link
      </button>
      <Page token={token} />
    </>
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('what a link shows on arrival', () => {
  it('shows neither the form nor a verdict while the token is checked', async () => {
    check.mockReturnValue(pendingAnswer<TokenCheck>().promise);

    await showPage(<Page token="t1" />);

    expect(check).toHaveBeenCalledExactlyOnceWith('t1');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('greets the account a good token names, with the fields to fill', async () => {
    check.mockResolvedValue({ valid: true, username: 'ana' });

    await showPage(<Page token="t1" />);

    expect(screen.getByRole('heading', { name: 'Confirm your address' })).toBeTruthy();
    expect(screen.getByText('ana')).toBeTruthy();
    expect(screen.getByText('a field')).toBeTruthy();
  });

  it('says the link is invalid when the server says the token is', async () => {
    check.mockResolvedValue({ valid: false });

    await showPage(<Page token="old" />);

    expect(screen.getByRole('heading', { name: 'Invalid link' })).toBeTruthy();
    expect(screen.getByText('Ask for a new one.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  });

  it('says the same when the token cannot be checked', async () => {
    check.mockRejectedValue(new Error('offline'));

    await showPage(<Page token="t1" />);

    expect(screen.getByRole('heading', { name: 'Invalid link' })).toBeTruthy();
  });

  it('says the same of an address with no token, and asks the server nothing', async () => {
    await showPage(<Page />);

    expect(screen.getByRole('heading', { name: 'Invalid link' })).toBeTruthy();
    expect(check).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'a refusal', settle: (late: Late) => late.refuse(new Error('gone')) },
    { name: 'an answer', settle: (late: Late) => late.answer({ valid: false }) },
  ])('ignores $name for a token the address no longer carries', async ({ settle }) => {
    const late = pendingAnswer<TokenCheck>();
    check.mockReturnValueOnce(late.promise).mockResolvedValueOnce({ valid: true, username: 'ben' });
    await showPage(<TwoLinks />);
    await press('Other link');
    expect(screen.getByText('ben')).toBeTruthy();

    await act(async () => settle(late));

    expect(screen.getByText('ben')).toBeTruthy();
    expect(screen.queryByText('Invalid link')).toBeNull();
  });
});

type Late = ReturnType<typeof pendingAnswer<TokenCheck>>;

describe('redeeming a link', () => {
  it('says it is done, then opens the sign-in screen', async () => {
    vi.useFakeTimers();
    check.mockResolvedValue({ valid: true });
    redeem.mockResolvedValue(undefined);
    const router = await showPage(<Page token="t1" />);

    await press('Confirm');

    expect(screen.getByRole('heading', { name: 'Address confirmed' })).toBeTruthy();
    expect(screen.getByText('You can sign in.')).toBeTruthy();

    await act(async () => vi.advanceTimersByTimeAsync(2499));
    expect(router.state.location.pathname).toBe('/start');

    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(router.state.location.pathname).toBe('/login');
  });

  it('opens nothing once the person has left the page', async () => {
    vi.useFakeTimers();
    check.mockResolvedValue({ valid: true });
    redeem.mockResolvedValue(undefined);
    const router = await showPage(<Page token="t1" />);
    await press('Confirm');
    cleanup();

    await vi.advanceTimersByTimeAsync(5000);

    expect(router.state.location.pathname).toBe('/start');
  });

  it('opens nothing when the server answers after the person has left', async () => {
    vi.useFakeTimers();
    const answer = pendingAnswer<void>();
    check.mockResolvedValue({ valid: true });
    redeem.mockReturnValue(answer.promise);
    const router = await showPage(<Page token="t1" />);
    await press('Confirm');
    cleanup();

    answer.answer();
    await vi.advanceTimersByTimeAsync(5000);

    expect(router.state.location.pathname).toBe('/start');
  });

  it('sends the form when it is submitted from a field', async () => {
    check.mockResolvedValue({ valid: true });
    redeem.mockResolvedValue(undefined);
    await showPage(<Page token="t1" />);

    await act(async () => {
      fireEvent.submit(screen.getByText('a field'));
    });

    expect(redeem).toHaveBeenCalledTimes(1);
  });

  it('is busy while the server works', async () => {
    check.mockResolvedValue({ valid: true });
    redeem.mockReturnValue(pendingAnswer<void>().promise);
    await showPage(<Page token="t1" />);

    await press('Confirm');

    expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true');
  });

  it('says it failed and keeps the form, then forgets it on the next try', async () => {
    check.mockResolvedValue({ valid: true });
    redeem.mockRejectedValueOnce(new Error('409')).mockResolvedValueOnce(undefined);
    await showPage(<Page token="t1" />);

    await press('Confirm');

    expect(screen.getByText('Confirmation failed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy();

    await press('Confirm');

    expect(screen.queryByText('Confirmation failed')).toBeNull();
    expect(screen.getByText('Address confirmed')).toBeTruthy();
  });

  it('cannot be pressed while the page says a field is missing', async () => {
    check.mockResolvedValue({ valid: true });
    await showPage(<Page token="t1" disabled />);

    await press('Confirm');

    expect(redeem).not.toHaveBeenCalled();
  });
});
