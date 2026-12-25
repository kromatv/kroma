import type { PairingStatus, QuickConnectInit } from '@kromatv/client/accounts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pairedSession } from '#tv/shared/providers/server-owner.fixture';
import { startPairing } from './pairing';

const POLL_MS = 2500;

const minted = (code: string, expiresInSec = 300): QuickConnectInit => ({
  code,
  secret: `secret-${code}`,
  expiresInSec,
  authorizeUrl: null,
});

const down = () => Promise.reject(new TypeError('Failed to fetch'));

function pairing(...codes: QuickConnectInit[]) {
  const initiate = vi.fn<(previous?: string) => Promise<QuickConnectInit>>(down);
  for (const init of codes) {
    initiate.mockResolvedValueOnce(init);
  }
  const poll = vi.fn<(secret: string) => Promise<PairingStatus>>();
  poll.mockResolvedValue({ status: 'pending' });
  const heard = { onCode: vi.fn(), onApproved: vi.fn(), onUnavailable: vi.fn() };
  const stop = startPairing({ quickConnect: { initiate, poll }, ...heard });
  return { initiate, poll, stop, ...heard };
}

const after = (ms: number) => vi.advanceTimersByTimeAsync(ms);

async function answeredLate(answer: PairingStatus) {
  const asked = pairing(minted('1111', 6), minted('2222'));
  const asking: ((answer: PairingStatus) => void)[] = [];
  asked.poll.mockReturnValueOnce(
    new Promise((resolve) => {
      asking.push(resolve);
    }),
  );
  await after(3000);
  asking[0]?.(answer);
  await after(POLL_MS * 2);
  return asked;
}

beforeEach(() => vi.useFakeTimers());

afterEach(() => vi.useRealTimers());

describe('startPairing', () => {
  it('shows a code at once, with no earlier one to revoke', async () => {
    const { initiate, onCode } = pairing(minted('1111'));

    await after(0);

    expect(initiate).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(onCode).toHaveBeenCalledExactlyOnceWith(minted('1111'));
  });

  it('asks about the code every two and a half seconds', async () => {
    const { poll } = pairing(minted('1111'));

    await after(POLL_MS * 3);

    expect(poll.mock.calls).toEqual([['secret-1111'], ['secret-1111'], ['secret-1111']]);
  });

  it('hands over the session once the code is approved, and asks no more', async () => {
    const { poll, onApproved, initiate } = pairing(minted('1111'));
    const session = pairedSession();
    poll.mockResolvedValue({ status: 'authorized', ...session });

    await after(600_000);

    expect(onApproved).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(session));
    expect(poll).toHaveBeenCalledOnce();
    expect(initiate).toHaveBeenCalledOnce();
  });

  it.each([
    ['five seconds early', 60, 55_000],
    ['half its life early when it is short', 6, 3000],
    ['after a second at the soonest', 0, 1000],
  ])('replaces a code before it lapses, %s', async (_, expiresInSec, renewedAt) => {
    const { initiate, poll } = pairing(minted('1111', expiresInSec), minted('2222'));
    poll.mockReturnValue(new Promise(() => undefined));
    await after(renewedAt - 1);
    const before = initiate.mock.calls.length;

    await after(1);

    expect(before).toBe(1);
    expect(initiate).toHaveBeenLastCalledWith('secret-1111');
  });

  it('asks about the new code only, once it replaced one', async () => {
    const { poll } = pairing(minted('1111', 6), minted('2222'));

    await after(3000 + POLL_MS);

    expect(poll.mock.calls).toEqual([['secret-1111'], ['secret-2222']]);
  });

  it('replaces a code the server no longer knows', async () => {
    const { poll, onCode } = pairing(minted('1111'), minted('2222'));
    poll.mockResolvedValueOnce({ status: 'expired' });

    await after(POLL_MS);

    expect(onCode).toHaveBeenLastCalledWith(minted('2222'));
  });

  it('keeps the code when a poll fails', async () => {
    const { poll, onUnavailable } = pairing(minted('1111'));
    poll.mockImplementation(down);

    await after(POLL_MS * 2);

    expect(poll).toHaveBeenCalledTimes(2);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('says so when the server gives no code', async () => {
    const { onUnavailable, onCode } = pairing();

    await after(0);

    expect(onUnavailable).toHaveBeenCalledOnce();
    expect(onCode).not.toHaveBeenCalled();
  });

  it('asks again five seconds after the server gave no code', async () => {
    const { initiate, onCode } = pairing();
    await after(4999);
    const early = initiate.mock.calls.length;
    initiate.mockResolvedValueOnce(minted('1111'));

    await after(1);

    expect(early).toBe(1);
    expect(onCode).toHaveBeenCalledExactlyOnceWith(minted('1111'));
  });

  it('hands the last code back when it asks again after a renewal that failed', async () => {
    const { initiate } = pairing(minted('1111', 6));

    await after(3000 + 5000);

    expect(initiate.mock.calls).toEqual([[undefined], ['secret-1111'], ['secret-1111']]);
  });

  describe('an answer about a code that was replaced meanwhile', () => {
    it('starts no second round of questions', async () => {
      const { poll } = await answeredLate({ status: 'pending' });

      expect(poll.mock.calls).toEqual([['secret-1111'], ['secret-2222'], ['secret-2222']]);
    });

    it('leaves the new code alone when it says that the old one lapsed', async () => {
      const { initiate } = await answeredLate({ status: 'expired' });

      expect(initiate).toHaveBeenCalledTimes(2);
    });

    it('signs the profile in when it is an approval', async () => {
      const { onApproved, poll } = await answeredLate({ status: 'authorized', ...pairedSession() });

      expect(onApproved).toHaveBeenCalledOnce();
      expect(poll).toHaveBeenCalledOnce();
    });
  });

  it('says nothing once stopped, whatever was on its way', async () => {
    const early = pairing(minted('1111'));
    const refused = pairing();
    early.stop();
    refused.stop();

    await after(600_000);

    expect(early.onCode).not.toHaveBeenCalled();
    expect(refused.onUnavailable).not.toHaveBeenCalled();
    expect(early.poll).not.toHaveBeenCalled();
  });

  it('drops an approval that arrives after it was stopped', async () => {
    const { poll, stop, onApproved, initiate } = pairing(minted('1111'));
    poll.mockImplementation(() => {
      stop();
      return Promise.resolve({ status: 'authorized', ...pairedSession() });
    });

    await after(600_000);

    expect(poll).toHaveBeenCalledOnce();
    expect(onApproved).not.toHaveBeenCalled();
    expect(initiate).toHaveBeenCalledOnce();
  });
});
