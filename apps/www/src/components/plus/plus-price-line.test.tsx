// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CIRCLE_PLAN, HOME_PLAN, HOME_PLAN_BY_MONTH, selling } from '#site/lib/price-list.fixture';
import { PlusPriceLine } from './plus-price-line.component';

describe('PlusPriceLine', () => {
  it('names the lowest price anybody can pay now', () => {
    const cheaper = { ...CIRCLE_PLAN, yearly: { ...CIRCLE_PLAN.yearly, amount: 100 } };

    render(<PlusPriceLine prices={selling([cheaper, HOME_PLAN])} />);

    expect(screen.getByText('From $29 a year, for you and everyone you invite')).toBeTruthy();
  });

  it('names the price of a month too, when that can be paid', () => {
    render(<PlusPriceLine prices={selling([HOME_PLAN_BY_MONTH])} />);

    expect(
      screen.getByText('From $3 a month or $29 a year, for you and everyone you invite'),
    ).toBeTruthy();
  });

  it('names no price before it knows one, nor when nothing is on sale', () => {
    const { container, rerender } = render(<PlusPriceLine prices={{ kind: 'loading' }} />);
    expect(container.textContent).toBe('');

    rerender(<PlusPriceLine prices={selling([CIRCLE_PLAN])} />);
    expect(container.textContent).toBe('');
  });
});
