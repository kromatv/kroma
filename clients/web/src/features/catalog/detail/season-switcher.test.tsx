// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import { SeasonSwitcher } from './season-switcher.component';
import { heldSeason } from './title-stage.fixture';

vi.hoisted(() => {
  vi.stubEnv('NODE_ENV', 'development');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

afterEach(cleanup);

const season = (number: number, ownName: string | null) =>
  heldSeason(number, { ownName, episodes: [] });

function switcher(onPick: (n: number) => void) {
  return render(
    <I18nProvider locale="en">
      <SeasonSwitcher
        seasons={[season(1, 'Book One: Water'), season(2, null)]}
        current={1}
        onPick={onPick}
      />
    </I18nProvider>,
  );
}

it('names each season by its own name over its number, or by its number alone', () => {
  switcher(() => {});

  expect(screen.getByText('Book One: Water')).toBeTruthy();
  expect(screen.getByText('Season 1 · 1 episode')).toBeTruthy();
  expect(screen.getByText('Season 2')).toBeTruthy();
  expect(screen.getByText('1 episode')).toBeTruthy();
});

it('picks the season pressed', () => {
  const onPick = vi.fn();
  switcher(onPick);

  fireEvent.click(screen.getByText('Season 2'));

  expect(onPick).toHaveBeenCalledWith(2);
});
