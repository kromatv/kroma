// @vitest-environment jsdom
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Account, Bridge, Television } from './api.gen';
import { HuePairing } from './hue-pairing.component';

const inputHost = createInputTestHost();

const BRIDGE: Bridge = { id: '001788fffe123456', name: 'Hue Bridge', address: '192.168.1.20' };
const SALON_TV: Television = { id: 'd1', name: 'Salon TV' };
const OPERATOR: Account = { serverNetwork: true };
const MEMBER: Account = { serverNetwork: false };

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function click(element: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

function typeAddress() {
  const byAddress = screen.queryByRole('button', { name: 'lights.byAddress' });
  if (byAddress) {
    click(byAddress);
  }
  fireEvent.change(screen.getByLabelText('lights.bridgeAddress'), {
    target: { value: '192.168.1.20' },
  });
}

async function render(answers: Answers, account: Account = OPERATOR) {
  const host = moduleHost({ 'GET /hue/televisions': [], ...answers });
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <Host>
            <Suspense fallback="waiting">
              <HuePairing {...account} />
            </Suspense>
          </Host>
        </I18nProvider>
      </KitProvider>,
    );
  });
  await waitFor(() => expect(screen.queryByText('waiting')).toBeNull());
  return host;
}

async function throughTheSalon(answers: Answers) {
  const host = await render({ 'GET /hue/televisions': [SALON_TV], ...answers });
  click(screen.getByRole('combobox', { name: /lights\.reachFrom/ }));
  click(screen.getByRole('option', { name: 'lights.throughTelevision {"television":"Salon TV"}' }));
  return host;
}

describe('HuePairing, on this server network', () => {
  it('pairs the bridge at the address typed', async () => {
    const host = await render({ 'POST /hue/bridge': BRIDGE });

    typeAddress();
    click(screen.getByRole('button', { name: 'lights.connect' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /hue/bridge',
        body: { address: '192.168.1.20' },
      }),
    );
  });

  it('asks for the button when the bridge waits for it', async () => {
    await render({ 'POST /hue/bridge': new Error('lights.pressLinkButton') });

    typeAddress();
    click(screen.getByRole('button', { name: 'lights.connect' }));

    expect(await screen.findByText('lights.pressLinkButton')).toBeTruthy();
  });

  it('pairs a bridge the search found', async () => {
    const host = await render({
      'POST /hue/search': [{ id: BRIDGE.id, address: '192.168.1.20' }],
      'POST /hue/bridge': BRIDGE,
    });

    click(screen.getByRole('button', { name: 'lights.search' }));
    expect(await screen.findByText('lights.foundBridge')).toBeTruthy();
    click(screen.getByRole('button', { name: 'lights.connect' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /hue/bridge',
        body: { address: '192.168.1.20' },
      }),
    );
  });

  it('asks for the address when the search finds nothing', async () => {
    await render({ 'POST /hue/search': [] });

    click(screen.getByRole('button', { name: 'lights.search' }));

    expect(await screen.findByText('lights.noneFound')).toBeTruthy();
  });

  it('keeps the address field folded until asked for', async () => {
    await render({});

    expect(screen.queryByLabelText('lights.bridgeAddress')).toBeNull();
    click(screen.getByRole('button', { name: 'lights.byAddress' }));

    expect(screen.getByLabelText('lights.bridgeAddress')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'lights.byAddress' })).toBeNull();
  });

  it('says how to reach another home while no television listens', async () => {
    await render({});

    expect(screen.getByText('lights.farHint')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: /lights\.reachFrom/ })).toBeNull();
  });
});

describe('HuePairing, through a television', () => {
  it('pairs the bridge at the address typed through the television chosen', async () => {
    const host = await throughTheSalon({ 'POST /hue/bridge': BRIDGE });

    typeAddress();
    click(screen.getByRole('button', { name: 'lights.connect' }));

    expect(screen.getByText('lights.throughHint {"television":"Salon TV"}')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'lights.search' })).toBeNull();
    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /hue/bridge',
        body: { address: '192.168.1.20', television: 'd1' },
      }),
    );
  });

  it('says the person in front of the television refused', async () => {
    await throughTheSalon({ 'POST /hue/bridge': new Error('lights.televisionDeclined') });

    typeAddress();
    click(screen.getByRole('button', { name: 'lights.connect' }));

    expect(await screen.findByText('lights.televisionDeclined')).toBeTruthy();
  });
});

describe('HuePairing, for an account that does not manage the server', () => {
  it('asks to open KROMA on a television at home while none listens', async () => {
    await render({}, MEMBER);

    expect(screen.getByText('lights.noTelevision')).toBeTruthy();
    expect(screen.queryByLabelText('lights.bridgeAddress')).toBeNull();
  });

  it('pairs through its own television and never offers the server network', async () => {
    const host = await render(
      { 'GET /hue/televisions': [SALON_TV], 'POST /hue/bridge': BRIDGE },
      MEMBER,
    );

    click(screen.getByRole('combobox', { name: /lights\.reachFrom/ }));
    expect(screen.queryByRole('option', { name: 'lights.fromServer' })).toBeNull();
    click(
      screen.getByRole('option', { name: 'lights.throughTelevision {"television":"Salon TV"}' }),
    );
    typeAddress();
    click(screen.getByRole('button', { name: 'lights.connect' }));

    expect(screen.queryByRole('button', { name: 'lights.search' })).toBeNull();
    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /hue/bridge',
        body: { address: '192.168.1.20', television: 'd1' },
      }),
    );
  });
});
