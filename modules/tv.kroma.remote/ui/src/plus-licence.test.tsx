// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Licence } from './api.gen';
import { LICENCE, mount, VIEW } from './plus.fixture';
import { PlusLicence } from './plus-licence.component';
import type { PlusNotesProps } from './plus-notes.component';

const { traffic } = LICENCE;
const TERABYTE = 1024 ** 4;
const RESET = 'January 15, 2100';

const DIRECT = { ...VIEW, direct: true };
const OPEN = { state: 'open', ip: '203.0.113.7', untilMs: 0 };
const PUBLIC_ROUTE = 'GET /admin/network/public-route';

const show = (
  changed: Partial<Licence> = {},
  known: Partial<PlusNotesProps> = {},
  answers: Answers = {},
) =>
  mount(
    <PlusLicence
      licence={{ ...LICENCE, ...changed }}
      isStale={false}
      isUnpaid={false}
      {...known}
    />,
    answers,
  );

afterEach(cleanup);

describe('PlusLicence', () => {
  it('says what the licence is, until when, and how much of it is used', async () => {
    await show();

    expect(screen.getByText('admin.plusPlanSize {"size":"1 TB"}')).toBeTruthy();
    expect(screen.getByText('admin.plusRenews {"date":"June 15, 2100"}')).toBeTruthy();
    expect(screen.getByText('admin.plusUsedOf {"used":"256 GB","included":"1 TB"}')).toBeTruthy();
    expect(screen.getByText(`admin.plusResets {"date":"${RESET}"}`)).toBeTruthy();
    expect(
      screen.getByRole('progressbar', { name: 'admin.plusTraffic' }).getAttribute('aria-valuenow'),
    ).toBe('25');
    expect(screen.queryByText(/plusUnpaid/)).toBeNull();
  });

  it('says how long a licence that will not renew is paid for', async () => {
    await show({ renews: false });

    expect(screen.getByText('admin.plusPaidUntil {"date":"June 15, 2100"}')).toBeTruthy();
  });

  it('draws no limit on a licence for life', async () => {
    await show({
      traffic: { ...traffic, included: null },
      paidUntil: null,
      endsAt: null,
    });

    expect(screen.getByText('admin.plusUnlimited')).toBeTruthy();
    expect(screen.getByText('admin.plusForLife')).toBeTruthy();
    expect(screen.getByText('256 GB')).toBeTruthy();
    expect(screen.queryAllByRole('progressbar')).toEqual([]);
  });

  it.each([
    [12.4 * 1024 ** 2, 'admin.plusUsedOf {"used":"12.4 MB","included":"1 TB"}'],
    [1024 ** 3, 'admin.plusUsedOf {"used":"1 GB","included":"1 TB"}'],
    [2.5 * TERABYTE, 'admin.plusUsedOf {"used":"2.5 TB","included":"1 TB"}'],
  ])('writes %d bytes in the unit that suits them', async (used, said) => {
    await show({ traffic: { ...traffic, used } });

    expect(screen.getByText(said)).toBeTruthy();
  });

  it.each([
    ['volume', `admin.plusSlowedVolume {"date":"${RESET}"}`],
    ['operator', 'admin.plusSlowedOperator {"reason":"Shared outside the household"}'],
  ] as const)('says why the relay is slower: %s', async (why, said) => {
    const reason = 'Shared outside the household';

    await show({ standing: { state: 'slowed', bps: 4_000_000, why, reason } });

    expect(screen.getByText('admin.plusSlowed')).toBeTruthy();
    expect(screen.getByText(said)).toBeTruthy();
  });

  it('gives the reason a licence was blocked for, and no deadline beside it', async () => {
    await show({ standing: { state: 'blocked', reason: 'Reported' } }, { isUnpaid: true });

    expect(screen.getByText('admin.plusBlockedHint {"reason":"Reported"}')).toBeTruthy();
    expect(screen.queryByText(/plusUnpaid/)).toBeNull();
  });

  it('warns that the renewal was not paid, and says when the relay stops', async () => {
    await show({}, { isUnpaid: true });

    expect(screen.getByText('admin.plusUnpaid {"date":"June 29, 2100"}')).toBeTruthy();
    expect(screen.getByText('admin.plusPaidUntil {"date":"June 15, 2100"}')).toBeTruthy();
  });

  it('says that what it shows may be out of date', async () => {
    await show({}, { isStale: true });

    expect(screen.getByText('admin.plusStale')).toBeTruthy();
  });

  it.each([
    ['goes through the relay while direct is off', { 'GET /remote': VIEW }, 'admin.plusMeterRelay'],
    [
      'goes through the relay until direct is ready',
      { 'GET /remote': DIRECT, [PUBLIC_ROUTE]: { state: 'asking' } },
      'admin.plusMeterWaiting',
    ],
    [
      'goes straight to the apps once it is',
      { 'GET /remote': DIRECT, [PUBLIC_ROUTE]: OPEN },
      'admin.plusMeterDirect',
    ],
  ])('says that what is watched %s', async (_, answers, said) => {
    await show({}, {}, answers);

    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.getAllByText(/admin\.plusMeter/)).toHaveLength(1);
  });

  it.each(['blocked', 'ended'] as const)('says nothing of a way in once %s', async (state) => {
    await show({ standing: { state } });

    expect(screen.queryByText(/admin\.plusMeter/)).toBeNull();
  });
});
