// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

import { PlusPlans } from './plus-plans.component';

const PLAN = {
  id: 'plus-10',
  accounts: 10,
  monthlyBytes: 1024 ** 4,
  bps: 100_000_000,
  yearly: { amount: 2900, currencies: ['usd', 'eur'] },
};

afterEach(() => vi.unstubAllGlobals());

const selling = (plans: unknown[], soldIn: string[] = []) =>
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => Response.json({ plans, soldIn })),
  );

describe('PlusPlans', () => {
  it('shows what each plan costs and holds, with the terms beside', async () => {
    selling([PLAN]);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText('Up to 10 accounts')).toBeTruthy();
    expect(screen.getByText('$29')).toBeTruthy();
    expect(screen.getByText('a year, or $2.42 a month')).toBeTruthy();
    expect(screen.getByText('1 TB through the relay each month')).toBeTruthy();
    expect(screen.getByText('Up to 100 Mb/s')).toBeTruthy();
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

    await screen.findByText('Up to 10 accounts');
    expect(screen.queryByText(/^Countries served/)).toBeNull();
  });

  it('says it is not on sale while the service sells nothing', async () => {
    selling([]);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText('KROMA+ is not on sale yet.')).toBeTruthy();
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
});
