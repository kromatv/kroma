// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Licence } from './api.gen';
import { LICENCE, mount } from './plus.fixture';
import { PlusLicence } from './plus-licence.component';
import type { PlusNotesProps } from './plus-notes.component';

const { accounts, traffic } = LICENCE;
const RESET = 'January 15, 2100';

const show = (changed: Partial<Licence> = {}, known: Partial<PlusNotesProps> = {}) =>
  mount(
    <PlusLicence
      licence={{ ...LICENCE, ...changed }}
      isStale={false}
      isUnpaid={false}
      {...known}
    />,
    {},
  );

afterEach(cleanup);

describe('PlusLicence', () => {
  it('says what the licence is, until when, and how much of it is used', async () => {
    await show();

    expect(screen.getByText('admin.plusPlanAccounts {"count":10}')).toBeTruthy();
    expect(screen.getByText('admin.plusRenews {"date":"June 15, 2100"}')).toBeTruthy();
    expect(screen.getByText('admin.plusUsedOf {"used":"4","included":"10"}')).toBeTruthy();
    expect(screen.getByText(`admin.plusResets {"date":"${RESET}"}`)).toBeTruthy();
    expect(
      screen.getByRole('progressbar', { name: 'admin.plusTraffic' }).getAttribute('aria-valuenow'),
    ).toBe('25');
  });

  it('says how long a licence that will not renew is paid for', async () => {
    await show({ renews: false });

    expect(screen.getByText('admin.plusPaidUntil {"date":"June 15, 2100"}')).toBeTruthy();
  });

  it('draws no limit on a licence for life', async () => {
    await show({
      accounts: { count: 40 },
      traffic: { ...traffic, included: null },
      paidUntil: null,
      endsAt: null,
    });

    expect(screen.getByText('admin.plusUnlimited')).toBeTruthy();
    expect(screen.getByText('admin.plusForLife')).toBeTruthy();
    expect(screen.getByText('40')).toBeTruthy();
    expect(screen.queryAllByRole('progressbar')).toEqual([]);
  });

  it.each([
    ['volume', `admin.plusSlowedVolume {"date":"${RESET}"}`],
    ['accounts', 'admin.plusSlowedAccounts'],
    ['operator', 'admin.plusSlowedOperator {"reason":"Shared outside the household"}'],
  ] as const)('says why the relay is slower: %s', async (why, said) => {
    const reason = 'Shared outside the household';

    await show({ standing: { state: 'slowed', bps: 4_000_000, why, reason } });

    expect(screen.getByText('admin.plusSlowed')).toBeTruthy();
    expect(screen.getByText(said)).toBeTruthy();
  });

  it('gives the reason a licence was blocked for, and no deadline beside it', async () => {
    await show({
      standing: { state: 'blocked', reason: 'Reported' },
      accounts: { ...accounts, slowedAt: traffic.resetsAt },
    });

    expect(screen.getByText('admin.plusBlockedHint {"reason":"Reported"}')).toBeTruthy();
    expect(screen.queryByText(/plusTooManyAccounts/)).toBeNull();
  });

  it('warns that the renewal was not paid, and says when the relay stops', async () => {
    await show({}, { isUnpaid: true });

    expect(screen.getByText('admin.plusUnpaid {"date":"June 29, 2100"}')).toBeTruthy();
    expect(screen.getByText('admin.plusPaidUntil {"date":"June 15, 2100"}')).toBeTruthy();
  });

  it('warns of the day too many accounts will slow the relay', async () => {
    await show({ accounts: { count: 12, included: 10, slowedAt: traffic.resetsAt } });

    expect(screen.getByText(`admin.plusTooManyAccounts {"date":"${RESET}"}`)).toBeTruthy();
  });

  it('says once that there are too many accounts when the relay is already slower for it', async () => {
    await show({
      standing: { state: 'slowed', why: 'accounts' },
      accounts: { count: 12, included: 10, slowedAt: 1_700_000_000 },
    });

    expect(screen.queryByText(/plusTooManyAccounts/)).toBeNull();
  });

  it('says that what it shows may be out of date', async () => {
    await show({}, { isStale: true });

    expect(screen.getByText('admin.plusStale')).toBeTruthy();
  });
});
