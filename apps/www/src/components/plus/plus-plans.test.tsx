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
  yearly: { amount: 2900, currency: 'eur' },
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
    expect(screen.getByText('€29 a year')).toBeTruthy();
    expect(screen.getByText('1 TB through the relay each month')).toBeTruthy();
    expect(screen.getByText('Up to 100 Mb/s')).toBeTruthy();
    expect(screen.getByText('Terms of sale').getAttribute('href')).toBe('/plus/terms');
  });

  it('names the countries a buyer may live in', async () => {
    selling([PLAN], ['CH', 'LI']);

    render(<PlusPlans id="plans" />);

    expect(await screen.findByText(/^Sold only in: Switzerland, Liechtenstein\./)).toBeTruthy();
  });

  it('names no country when it sells in all of them', async () => {
    selling([PLAN]);

    render(<PlusPlans id="plans" />);

    await screen.findByText('Up to 10 accounts');
    expect(screen.queryByText(/^Sold only in/)).toBeNull();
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
