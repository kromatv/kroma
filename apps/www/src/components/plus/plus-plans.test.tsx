// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { monthlyUse } from '#site/lib/plus-estimate';
import type { PlusPlan } from '#site/lib/plus-plans';
import { CIRCLE_PLAN, HOME_PLAN, HOME_PLAN_BY_MONTH, selling } from '#site/lib/price-list.fixture';

vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

import { PlusPlans } from './plus-plans.component';

const holding = (id: string, monthlyBytes: number): PlusPlan => ({
  ...HOME_PLAN,
  id,
  monthlyBytes,
});

const FAMILY_PLAN: PlusPlan = {
  ...holding('plus-family', 2.5 * 1024 ** 4),
  yearly: { amount: 5900, currencies: ['usd', 'eur'] },
};

const card = (name: string) => {
  const found = screen.getByRole('heading', { name }).closest('article');
  if (!found) {
    throw new Error(`no card is named ${name}`);
  }
  return within(found);
};

const watch = (films: string) =>
  fireEvent.change(screen.getByRole('slider', { name: /How many films a week/ }), {
    target: { value: films },
  });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('PlusPlans', () => {
  it('shows what each plan costs and holds, with the terms beside', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);

    const home = card('For a household');
    expect(home.getByText('$29')).toBeTruthy();
    expect(home.getByText('a year, so $2.42 a month')).toBeTruthy();
    expect(home.getByText('1 TB a month')).toBeTruthy();
    expect(home.getByText('About 150 films in HD, or 50 in 4K')).toBeTruthy();
    expect(home.getByText('Up to 100 Mb/s, about 12 films at once')).toBeTruthy();
    expect(screen.getByText('General terms').getAttribute('href')).toBe('/plus/terms');
  });

  it('names a plan it has no words for by its size', () => {
    render(<PlusPlans id="plans" prices={selling([{ ...HOME_PLAN, id: 'plus-new' }])} />);

    expect(card('1 TB').getByText('$29')).toBeTruthy();
  });

  it('writes the price in the money of the visitor', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'fr']);

    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);

    expect(screen.getByText('€29')).toBeTruthy();
  });

  it('points at the smallest plan that holds what the visitor watches', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN, FAMILY_PLAN, CIRCLE_PLAN])} />);
    expect(card('For a household').getByText('Enough for you')).toBeTruthy();
    expect(card('For a household').getByText('You would use 28% of it')).toBeTruthy();
    expect(screen.getByText('About 290 GB a month')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: '4K' }));
    watch('14');

    expect(card('For a household').getByText('Too small for that')).toBeTruthy();
    expect(card('For family and friends').getByText('Enough for you')).toBeTruthy();
    expect(card('For family and friends').getByText('You would use 48% of it')).toBeTruthy();
    expect(screen.getByText('About 1.2 TB a month')).toBeTruthy();
    expect(screen.getAllByText('Enough for you')).toHaveLength(1);
  });

  it('fills the bar of a plan as far as the visitor uses it, and no further', () => {
    const month = monthlyUse({ filmsAWeek: 10, quality: 'hd' });
    const plans = [
      holding('plan-short', month / 2),
      holding('plan-full', month),
      holding('plan-wide', month * 4),
    ];

    const { container } = render(<PlusPlans id="plans" prices={selling(plans)} />);

    const bars = Array.from(
      container.querySelectorAll<HTMLElement>('article [style]'),
      ({ style }) => style.transform,
    );
    expect(bars).toEqual(['scaleX(1)', 'scaleX(1)', 'scaleX(0.25)']);
    expect(screen.getAllByText('Too small for that')).toHaveLength(1);
    expect(screen.getByText('You would use 100% of it')).toBeTruthy();
  });

  it('asks for one film a week at least', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);

    watch('0');

    expect(screen.getByRole('slider')).toHaveProperty('value', '1');
  });

  it('names the countries it is sold in, in order', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN], ['CH', 'JP', 'LI'])} />);

    expect(
      screen.getByText(/Countries served for now: Japan, Liechtenstein, and Switzerland\./),
    ).toBeTruthy();
  });

  it('names the only country it is sold in', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN], ['CH'])} />);

    expect(screen.getByText(/Countries served for now: Switzerland\./)).toBeTruthy();
  });

  it('names no country when it sells in all of them', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);

    expect(screen.queryByText(/Countries served/)).toBeNull();
  });

  it('holds the place of the plans until their prices are here', () => {
    render(<PlusPlans id="plans" prices={{ kind: 'loading' }} />);

    expect(screen.getByRole('status', { name: 'Loading the prices' })).toBeTruthy();
  });

  it('says it is not on sale while the service sells nothing', () => {
    render(<PlusPlans id="plans" prices={selling([])} />);

    expect(screen.getByText('KROMA+ is not on sale right now.')).toBeTruthy();
  });

  it('says the prices did not load rather than that nothing is on sale', () => {
    render(<PlusPlans id="plans" prices={{ kind: 'failed' }} />);

    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
  });

  it('opens the page where the plan is paid', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { href: location.href, assign });
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);
    const buy = screen.getByRole('button', { name: 'Buy KROMA+' });
    vi.stubGlobal('fetch', async () => Response.json({ url: 'https://checkout.stripe.com/c/1' }));

    fireEvent.click(buy);

    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/1'));
    expect(buy.getAttribute('aria-describedby')).toBe(screen.getByText('For a household').id);
  });

  it('shows and sells the month, once that is chosen', async () => {
    const fetched = vi.fn<typeof fetch>(async () => Response.json({}, { status: 500 }));
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN_BY_MONTH, FAMILY_PLAN])} />);
    expect(card('For a household').getByText('$29')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'By the year' })).toHaveProperty('checked', true);
    expect(screen.getByText('Up to 19% less when you pay by the year')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'By the month' }));

    const home = card('For a household');
    expect(home.getByText('$3')).toBeTruthy();
    expect(home.getByText('a month, so $36 for a whole year')).toBeTruthy();
    expect(card('For family and friends').getByText('a year, so $4.92 a month')).toBeTruthy();
    vi.stubGlobal('fetch', fetched);
    fireEvent.click(home.getByRole('button', { name: 'Buy KROMA+' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(fetched.mock.calls[0]?.[1]?.body).toBe(
      '{"plan":"plus-home","every":"month","lang":"en"}',
    );
  });

  it('asks nothing about it while no plan is sold by the month', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);

    expect(screen.queryByRole('radio', { name: 'By the month' })).toBeNull();
  });

  it('keeps a plan nobody can buy now in sight, with nothing to press', () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN, CIRCLE_PLAN])} />);

    const closed = screen.getByRole('button', { name: 'Not available right now' });
    expect(closed).toHaveProperty('disabled', true);
    expect(closed.getAttribute('aria-describedby')).toBe(screen.getByText('For a large circle').id);
    expect(screen.getAllByRole('button', { name: 'Buy KROMA+' })).toHaveLength(1);
  });

  it('says so when that page does not open, and lets it be tried again', async () => {
    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);
    const buy = screen.getByRole('button', { name: 'Buy KROMA+' });
    vi.stubGlobal('fetch', async () => Response.json({}, { status: 500 }));

    fireEvent.click(buy);

    expect((await screen.findByRole('alert')).textContent).toMatch(/did not open/);
    expect(screen.getByRole('button', { name: 'Buy KROMA+' })).toHaveProperty('disabled', false);
  });

  it('brings back somebody whose licence no server uses yet', () => {
    localStorage.setItem('kroma-plus-order', `cs_live_${'a'.repeat(58)}`);

    render(<PlusPlans id="plans" prices={selling([HOME_PLAN])} />);

    expect(screen.getByText(/no server uses yet/)).toBeTruthy();
    expect(screen.getByText('Activate KROMA+').getAttribute('href')).toBe('/plus/thanks');
  });
});
