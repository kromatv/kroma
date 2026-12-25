// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MullvadPanel } from './mullvad-panel.component';
import { fill, isHeld, mount, open, options, pick, press, pressOn, select } from './stage.fixture';
import { MULLVAD, PLACES } from './vpn.fixture';

const LOCATIONS = { 'GET /vpn/mullvad/locations': PLACES };
const CONNECTED = { 'POST /vpn/mullvad': { provider: MULLVAD } };
const ACCOUNT = '1234 5678 9012 3456';
const DIGITS = '1234567890123456';

const onConnected = vi.fn();
const onRouted = vi.fn();

function newcomer(answers: Answers = CONNECTED) {
  return open(<MullvadPanel held={null} onConnected={onConnected} onRouted={onRouted} />, {
    ...LOCATIONS,
    ...answers,
  });
}

function regular(answers: Answers = CONNECTED) {
  return open(<MullvadPanel held={MULLVAD} onConnected={onConnected} onRouted={onRouted} />, {
    ...LOCATIONS,
    ...answers,
  });
}

async function connectTo(country: string) {
  fill('vpn.mullvadAccount', ACCOUNT);
  await pick('vpn.mullvadCountry', country);
  await press('vpn.mullvadConnect');
}

const FULL = {
  code: 'maxDevices',
  devices: [
    { id: 'd1', name: 'old laptop', created: '2026-01-01' },
    { id: 'd2', name: 'old phone', created: '2026-02-01' },
  ],
};

async function refusedWith(refusal: object, answers: Answers = CONNECTED) {
  const refusals: Record<string, object> = { 'POST /vpn/mullvad': refusal };
  const host = await open(
    <MullvadPanel held={null} onConnected={onConnected} onRouted={onRouted} />,
    { ...LOCATIONS, ...answers },
    { refusals },
  );
  await connectTo('Sweden');
  return { host, accept: () => delete refusals['POST /vpn/mullvad'] };
}

const freeFirst = () =>
  pressOn(screen.getAllByRole('button', { name: 'vpn.mullvadRemoveDevice' })[0] ?? document.body);

const ownedOnly = () => pressOn(screen.getByRole('switch'));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('a first connection through Mullvad', () => {
  it('sends the digits of the account with the picked place', async () => {
    const host = await newcomer();

    fill('vpn.mullvadAccount', ACCOUNT);
    await pick('vpn.mullvadCountry', 'Sweden');
    await pick('vpn.mullvadCity', 'Malmo');
    await press('vpn.mullvadConnect');

    expect(host.requests.at(-1)).toEqual({
      route: 'POST /vpn/mullvad',
      body: { accountNumber: DIGITS, country: 'se', city: 'mma', ownedOnly: false },
    });
    expect(onConnected).toHaveBeenCalledOnce();
  });

  it('asks for any city of the country when none is picked', async () => {
    const host = await newcomer();

    await connectTo('Japan');

    expect(host.requests.at(-1)?.body).toMatchObject({ country: 'jp', city: null });
  });

  it('hides the account as it is typed', async () => {
    await newcomer();

    const field = screen.getByLabelText('vpn.mullvadAccount');

    expect(field.getAttribute('type')).toBe('password');
    expect(field.getAttribute('autocomplete')).toBe('off');
  });

  it('waits for a country before it can connect', async () => {
    await newcomer();

    fill('vpn.mullvadAccount', ACCOUNT);

    expect(isHeld('vpn.mullvadConnect')).toBe(true);
  });

  it('waits for a whole account number before it can connect', async () => {
    await newcomer();

    await pick('vpn.mullvadCountry', 'Sweden');
    fill('vpn.mullvadAccount', '1234 5678 9012 345');

    expect(isHeld('vpn.mullvadConnect')).toBe(true);
  });

  it('forgets the picked city when the country changes', async () => {
    const host = await newcomer();

    await pick('vpn.mullvadCountry', 'Sweden');
    await pick('vpn.mullvadCity', 'Malmo');
    await connectTo('Japan');

    expect(host.requests.at(-1)?.body).toMatchObject({ country: 'jp', city: null });
  });

  it('takes any city again once a city was picked', async () => {
    const host = await newcomer();

    await pick('vpn.mullvadCountry', 'Sweden');
    await pick('vpn.mullvadCity', 'Malmo');
    await pick('vpn.mullvadCity', 'vpn.mullvadAnyCity');
    fill('vpn.mullvadAccount', ACCOUNT);
    await press('vpn.mullvadConnect');

    expect(host.requests.at(-1)?.body).toMatchObject({ country: 'se', city: null });
  });

  it('offers no other tunnel for the network rules yet', async () => {
    await newcomer();

    expect(screen.queryByRole('button', { name: 'vpn.mullvadAddToRouter' })).toBeNull();
  });
});

describe('the places on offer', () => {
  it('holds both pickers while the places load', () => {
    mount(<MullvadPanel held={null} onConnected={onConnected} onRouted={onRouted} />, LOCATIONS);

    expect(select('vpn.mullvadCountry').getAttribute('aria-disabled')).toBe('true');
    expect(select('vpn.mullvadCity').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('vpn.mullvadLoadingPlaces')).toBeTruthy();
  });

  it('says so when the places cannot be read', async () => {
    await newcomer({ 'GET /vpn/mullvad/locations': new Error('down') });

    expect(screen.getByText('vpn.mullvadPlacesFailed')).toBeTruthy();
  });

  it('lists every country and city Mullvad serves', async () => {
    await newcomer();

    expect(await options('vpn.mullvadCountry')).toEqual(['Sweden', 'Japan']);
    await pressOn(screen.getByRole('option', { name: 'Sweden' }));
    expect(await options('vpn.mullvadCity')).toEqual(['vpn.mullvadAnyCity', 'Gothenburg', 'Malmo']);
  });

  it('leaves the rented servers out once only owned ones are wanted', async () => {
    const host = await newcomer();

    await ownedOnly();

    expect(await options('vpn.mullvadCountry')).toEqual(['Sweden']);
    await pressOn(screen.getByRole('option', { name: 'Sweden' }));
    expect(await options('vpn.mullvadCity')).toEqual(['vpn.mullvadAnyCity', 'Gothenburg']);
    await pressOn(screen.getByRole('option', { name: 'Gothenburg' }));
    fill('vpn.mullvadAccount', ACCOUNT);
    await press('vpn.mullvadConnect');
    expect(host.requests.at(-1)?.body).toMatchObject({ city: 'got', ownedOnly: true });
  });
});

describe('a rented place picked before only owned servers are wanted', () => {
  it('leaves its country without the city', async () => {
    const host = await newcomer();
    fill('vpn.mullvadAccount', ACCOUNT);
    await pick('vpn.mullvadCountry', 'Sweden');
    await pick('vpn.mullvadCity', 'Malmo');

    await ownedOnly();
    await press('vpn.mullvadConnect');

    expect(host.requests.at(-1)?.body).toMatchObject({
      country: 'se',
      city: null,
      ownedOnly: true,
    });
  });

  it('has to be picked again when its whole country is rented', async () => {
    await newcomer();
    fill('vpn.mullvadAccount', ACCOUNT);
    await pick('vpn.mullvadCountry', 'Japan');

    await ownedOnly();

    expect(isHeld('vpn.mullvadConnect')).toBe(true);
  });

  it('keeps an owned city, both ways', async () => {
    const host = await newcomer();
    fill('vpn.mullvadAccount', ACCOUNT);
    await pick('vpn.mullvadCountry', 'Sweden');
    await pick('vpn.mullvadCity', 'Gothenburg');

    await ownedOnly();
    await ownedOnly();
    await press('vpn.mullvadConnect');

    expect(host.requests.at(-1)?.body).toMatchObject({ city: 'got', ownedOnly: false });
  });
});

describe('a server Mullvad already knows', () => {
  it('names its device and switches place without the account', async () => {
    const host = await regular();

    await pick('vpn.mullvadCountry', 'Japan');
    await press('vpn.mullvadSwitch');

    expect(screen.getByText('vpn.mullvadDevice {"name":"happy otter"}')).toBeTruthy();
    expect(host.requests.at(-1)?.body).toEqual({
      accountNumber: null,
      country: 'jp',
      city: null,
      ownedOnly: false,
    });
  });

  it('starts from the place in use', async () => {
    const host = await regular();

    await press('vpn.mullvadSwitch');

    expect(host.requests.at(-1)?.body).toMatchObject({ country: 'se', city: 'got' });
  });

  it('asks for the account again when another one is wanted', async () => {
    await regular();

    await press('vpn.mullvadOtherAccount');

    expect(screen.getByLabelText('vpn.mullvadAccount')).toBeTruthy();
    expect(isHeld('vpn.mullvadSwitch')).toBe(true);
    expect(screen.queryByRole('button', { name: 'vpn.mullvadAddToRouter' })).toBeNull();
  });

  it('keeps the picked place beside the default tunnel', async () => {
    const host = await regular({ 'POST /vpn/mullvad/router': { saved: [] } });

    await press('vpn.mullvadAddToRouter');

    expect(host.requests.at(-1)).toEqual({
      route: 'POST /vpn/mullvad/router',
      body: { country: 'se', city: 'got', ownedOnly: false },
    });
    expect(onRouted).toHaveBeenCalledOnce();
  });
});

describe('a connection Mullvad refuses', () => {
  it.each([
    ['accountNeeded', 'vpn.mullvadAccountNeeded'],
    ['invalidAccount', 'vpn.mullvadInvalidAccount'],
    ['noRelay', 'vpn.mullvadNoRelay'],
    ['throttled', 'vpn.mullvadThrottled'],
    ['unavailable', 'vpn.mullvadUnavailable'],
  ])('says why when the code is %s', async (code, text) => {
    await refusedWith({ code });

    expect(screen.getByText(text)).toBeTruthy();
    expect(onConnected).not.toHaveBeenCalled();
    expect(isHeld('vpn.mullvadConnect')).toBe(false);
  });

  it('lists the devices of a full account', async () => {
    await refusedWith(FULL);

    expect(screen.getByText('vpn.mullvadMaxDevices')).toBeTruthy();
    expect(screen.getByText('old laptop')).toBeTruthy();
    expect(screen.getByText('old phone')).toBeTruthy();
  });

  it('connects by itself once a device made room', async () => {
    const { host, accept } = await refusedWith(FULL, {
      ...CONNECTED,
      'POST /vpn/mullvad/devices/remove': null,
    });

    accept();
    await freeFirst();

    expect(host.requests.slice(-2)).toEqual([
      {
        route: 'POST /vpn/mullvad/devices/remove',
        body: { accountNumber: DIGITS, deviceId: 'd1' },
      },
      {
        route: 'POST /vpn/mullvad',
        body: { accountNumber: DIGITS, country: 'se', city: null, ownedOnly: false },
      },
    ]);
    expect(onConnected).toHaveBeenCalledOnce();
    expect(screen.queryByText('vpn.mullvadMaxDevices')).toBeNull();
  });

  it('keeps the devices on offer when one could not be removed', async () => {
    await refusedWith(FULL, { 'POST /vpn/mullvad/devices/remove': new Error('not yours') });

    await freeFirst();

    expect(screen.getByText('not yours')).toBeTruthy();
    expect(screen.getByText('old laptop')).toBeTruthy();
    expect(isHeld('vpn.mullvadConnect')).toBe(false);
    expect(onConnected).not.toHaveBeenCalled();
  });

  it('shows what the server said when the refusal is not one of Mullvad', async () => {
    await newcomer({ 'POST /vpn/mullvad': new Error('the module is down') });

    await connectTo('Sweden');

    expect(screen.getByText('the module is down')).toBeTruthy();
  });

  it('calls Mullvad unavailable when the server says nothing', async () => {
    await newcomer({});

    await connectTo('Sweden');

    expect(screen.getByText('vpn.mullvadUnavailable')).toBeTruthy();
  });
});
