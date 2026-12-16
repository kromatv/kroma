// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HeroMeta } from './hero-meta.component';

afterEach(cleanup);

describe('the meta line of a title page', () => {
  it('reads year, length and rating on one line', () => {
    const { container } = render(<HeroMeta facts={[2024, '2h46']} rating={8.1} />);

    expect(container.textContent).toBe('2024 · 2h46 · ★ 8.1');
  });

  it('leaves out a length the catalogue does not know', () => {
    const { container } = render(<HeroMeta facts={[2024, '']} rating={8.1} />);

    expect(container.textContent).toBe('2024 · ★ 8.1');
  });

  it('starts on the rating for a title with no other fact', () => {
    const { container } = render(<HeroMeta facts={[null]} rating={7} />);

    expect(container.textContent).toBe('★ 7.0');
  });

  it('closes on the age rating and the quality badge', () => {
    render(
      <HeroMeta
        facts={[2024]}
        ageRating={{ label: 'PG-13', country: 'US', borrowed: false }}
        badge="4K"
      />,
    );

    expect(screen.getByText('PG-13')).toBeTruthy();
    expect(screen.getByText('4K')).toBeTruthy();
  });
});
