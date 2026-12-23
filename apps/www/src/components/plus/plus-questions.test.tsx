// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { HOME_PLAN, selling } from '#site/lib/price-list.fixture';

vi.mock('#site/components/localized-link', () => ({
  L: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

import { PlusQuestions } from './plus-questions.component';

describe('PlusQuestions', () => {
  it('says in which moneys the price is the same, for a sale held to some countries', () => {
    const plans = [HOME_PLAN, { ...HOME_PLAN, id: 'plus-family' }];

    render(<PlusQuestions prices={selling(plans, ['CH'])} />);

    expect(screen.getByText('Where is KROMA+ sold?')).toBeTruthy();
    expect(screen.getByText(/The price is the same in USD and EUR, and/)).toBeTruthy();
  });

  it('leaves the question out while no country is known', () => {
    const { rerender } = render(<PlusQuestions prices={{ kind: 'loading' }} />);
    expect(screen.queryByText('Where is KROMA+ sold?')).toBeNull();

    rerender(<PlusQuestions prices={selling([HOME_PLAN])} />);

    expect(screen.queryByText('Where is KROMA+ sold?')).toBeNull();
    expect(screen.getByText('Do I need KROMA+?')).toBeTruthy();
  });
});
