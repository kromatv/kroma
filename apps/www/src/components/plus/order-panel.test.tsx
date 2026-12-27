import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keptOrder } from '#site/lib/plus-orders';
import { OrderPanel } from './order-panel.component';

const ORDER = `cs_live_${'a'.repeat(58)}`;
const KEY = 'KROMA-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE';
const READY = { state: 'ready', key: KEY, plan: 'plus-home' };

type Told = Record<string, string> | Error;

function told(...answers: Told[]) {
  const fetched = vi.fn<typeof fetch>(async () => {
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer instanceof Error) {
      throw answer;
    }
    return Response.json(answer);
  });
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

async function comeBack() {
  render(<OrderPanel />);
  await act(() => vi.advanceTimersByTimeAsync(0));
}

const later = () => act(() => vi.advanceTimersByTimeAsync(4000));
const returned = () =>
  act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
  });
const title = () => screen.getByRole('heading').textContent;

beforeEach(() => {
  vi.useFakeTimers();
  history.replaceState(null, '', `/plus/thanks?order=${ORDER}`);
});

describe('OrderPanel', () => {
  it('opens the server of the buyer with the licence filled in', async () => {
    told(READY);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await comeBack();

    const address = { target: { value: '192.168.1.50' } };
    fireEvent.change(screen.getByLabelText('Your KROMA server address'), address);
    fireEvent.click(screen.getByRole('button', { name: 'Activate KROMA+' }));

    expect(title()).toBe('Your licence is ready');
    expect(screen.getByText(KEY)).toBeTruthy();
    expect(open.mock.calls[0]?.[0]).toBe(`http://192.168.1.50:4040/admin/remote#plus=${KEY}`);
  });

  it('says it is on when the reader comes back from the server, and asks no more', async () => {
    const fetched = told(READY, { state: 'used' });
    await comeBack();
    await later();
    expect(fetched).toHaveBeenCalledTimes(1);

    await returned();
    await later();
    await returned();

    expect(title()).toBe('KROMA+ is on');
    expect(screen.queryByText(KEY)).toBeNull();
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(keptOrder()).toBeNull();
  });

  it('waits for a payment that is not confirmed yet, and asks nothing in a hidden tab', async () => {
    const fetched = told({ state: 'unpaid' }, READY);
    await comeBack();
    expect(screen.getByText(/waiting for the payment/)).toBeTruthy();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await later();
    expect(fetched).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue('visible');

    await later();

    expect(title()).toBe('Your licence is ready');
  });

  it('keeps the licence for the next visit', async () => {
    told(READY);

    await comeBack();

    expect(location.search).toBe('');
    expect(keptOrder()).toBe(ORDER);
  });

  it('says that a licence has ended', async () => {
    told({ state: 'ended' });

    await comeBack();

    expect(title()).toBe('This licence has ended');
    expect(keptOrder()).toBeNull();
  });

  it('says that it could not ask, and goes on asking', async () => {
    told(new Error('down'), READY);
    await comeBack();
    expect(screen.getByText(/could not be loaded/)).toBeTruthy();

    await later();

    expect(title()).toBe('Your licence is ready');
  });

  it('keeps showing the licence when a later question fails', async () => {
    told(READY, new Error('down'));
    await comeBack();

    await returned();

    expect(screen.getByText(KEY)).toBeTruthy();
  });

  it('thanks somebody who bought from their server', async () => {
    const fetched = told(READY);
    history.replaceState(null, '', '/plus/thanks');

    await comeBack();

    expect(title()).toBe('Thank you');
    expect(screen.getByText(/bought KROMA\+ from your server/)).toBeTruthy();
    expect(fetched).not.toHaveBeenCalled();
  });
});
