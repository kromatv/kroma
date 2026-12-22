// @vitest-environment jsdom
import type { RatingsCountry } from '@kromatv/client/accounts';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from '../accounts-stage.fixture';
import { RatingsCountryRow } from './ratings-country-row.component';

const HOUSEHOLD: RatingsCountry = { country: null, household: 'CH', countries: ['DE', 'FR'] };

const get = vi.fn();
const set = vi.fn();

async function show() {
  await showPage(<RatingsCountryRow />, { client: { accounts: { ratings: { get, set } } } });
  await screen.findByRole('combobox');
}

const chosen = () => screen.getByRole('combobox').getAttribute('aria-label');

async function choose(country: string) {
  await press(/Age ratings/, 'combobox');
  await press(country, 'option');
}

beforeEach(() => {
  get.mockResolvedValue(HOUSEHOLD);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('is not there until the server says whose ratings it shows', async () => {
  get.mockReturnValue(new Promise(() => undefined));

  await showPage(<RatingsCountryRow />, { client: { accounts: { ratings: { get, set } } } });

  expect(screen.queryByText('Age ratings')).toBeNull();
});

it('shows the country of the server for an account that picked none', async () => {
  await show();

  expect(chosen()).toBe('Age ratings: Same as the server (Switzerland)');
});

it('saves the country picked, and shows what the server kept', async () => {
  set.mockResolvedValue({ ...HOUSEHOLD, country: 'DE' });
  await show();

  await choose('Germany');

  expect(set).toHaveBeenCalledExactlyOnceWith('DE');
  await waitFor(() => expect(chosen()).toBe('Age ratings: Germany'));
  expect(screen.queryByText("Couldn't save")).toBeNull();
});

it('says a country the server refused was not saved', async () => {
  set.mockRejectedValue(new Error('offline'));
  await show();

  await choose('France');

  expect(screen.getByText("Couldn't save")).toBeTruthy();
  expect(chosen()).toContain('Same as the server');
});
