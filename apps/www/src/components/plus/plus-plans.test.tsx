// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

import { PlusPlans } from './plus-plans.component';

const PLAN = {
  id: 'plus-home',
  monthlyBytes: 1024 ** 4,
  bps: 100_000_000,
  yearly: { amount: 2900, currencies: ['usd', 'eur'] },
};

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const selling = (plans: unknown[], soldIn: string[] = []) =>
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => Response.json({ plans, soldIn })),
  );

describe('PlusPlans', () => {
  it('shows what each plan costs and holds, with the terms beside', async () => {
    selling([PLAN]);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText('1 TB a month')).toBeTruthy();
    expect(screen.getByText('$29')).toBeTruthy();
    expect(screen.getByText('a year, or $2.42 a month')).toBeTruthy();
    expect(screen.getByText('About 150 films in HD a month')).toBeTruthy();
    expect(screen.getByText('Up to 100 Mb/s, about 12 films at once')).toBeTruthy();
    expect(screen.getByText('General terms').getAttribute('href')).toBe('/plus/terms');
  });

  it('writes the price in the money of the visitor, and says which others it holds in', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'fr']);
    selling([PLAN]);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText('€29')).toBeTruthy();
    expect(screen.getByText(/^The same price in USD and EUR\./)).toBeTruthy();
  });

  it('counts the countries it is sold in, and names them in order', async () => {
    selling([PLAN], ['CH', 'JP', 'LI']);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText('Countries served: 3')).toBeTruthy();
    expect(screen.getByText('Japan, Liechtenstein, and Switzerland')).toBeTruthy();
  });

  it('counts no country when it sells in all of them', async () => {
    selling([PLAN]);

    render(<PlusPlans id="plans" />);

    await screen.findByText('1 TB a month');
    expect(screen.queryByText(/^Countries served/)).toBeNull();
  });

  it('says it is not on sale while the service sells nothing', async () => {
    selling([]);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText('KROMA+ is not on sale right now.')).toBeTruthy();
  });

  it('says the prices did not load rather than that nothing is on sale', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        throw new Error('offline');
      }),
    );

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText(/could not be loaded/)).toBeTruthy();
  });

  it('opens the page where the plan is paid', async () => {
    selling([PLAN]);
    const assign = vi.fn();
    vi.stubGlobal('location', { href: location.href, assign });
    render(<PlusPlans id="plans" />);
    const buy = await screen.findByRole('button', { name: 'Buy KROMA+' });
    vi.stubGlobal('fetch', async () => Response.json({ url: 'https://checkout.stripe.com/c/1' }));

    fireEvent.click(buy);

    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/1'));
    expect(buy.getAttribute('aria-describedby')).toBe(screen.getByText('1 TB a month').id);
  });

  it('keeps a plan nobody can buy now in sight, with nothing to press', async () => {
    selling([
      PLAN,
      { ...PLAN, id: 'plus-circle', monthlyBytes: 5 * 1024 ** 4, isAvailable: false },
    ]);

    render(<PlusPlans id="plans" />);

    const closed = await screen.findByRole('button', { name: 'Not available right now' });
    expect(closed).toHaveProperty('disabled', true);
    expect(closed.getAttribute('aria-describedby')).toBe(screen.getByText('5 TB a month').id);
    expect(screen.getAllByRole('button', { name: 'Buy KROMA+' })).toHaveLength(1);
  });

  it('says so when that page does not open, and lets it be tried again', async () => {
    selling([PLAN]);
    render(<PlusPlans id="plans" />);
    const buy = await screen.findByRole('button', { name: 'Buy KROMA+' });
    vi.stubGlobal('fetch', async () => Response.json({}, { status: 500 }));

    fireEvent.click(buy);

    expect((await screen.findByRole('alert')).textContent).toMatch(/did not open/);
    expect(screen.getByRole('button', { name: 'Buy KROMA+' })).toHaveProperty('disabled', false);
  });

  it('brings back somebody whose licence no server uses yet', async () => {
    selling([PLAN]);
    localStorage.setItem('kroma-plus-order', `cs_live_${'a'.repeat(58)}`);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText(/no server uses yet/)).toBeTruthy();
    expect(screen.getByText('Activate KROMA+').getAttribute('href')).toBe('/plus/thanks');
  });
});
