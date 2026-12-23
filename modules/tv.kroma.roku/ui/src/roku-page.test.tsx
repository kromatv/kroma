// @vitest-environment jsdom
import { type Answers, type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Device, RokuView } from './api.gen';
import RokuPage from './roku-page.component';

const BOX: Device = {
  serial: 'X1',
  name: 'Salon',
  model: 'Roku Ultra',
  ip: '192.168.1.50',
  softwareVersion: '14.0.4',
  lastSeen: '2026-12-01T10:00:00Z',
  developerEnabled: true,
  install: { status: 'none' },
};

const NO_BOX: RokuView = { devices: [], hasPassword: true, serverUrl: 'http://192.168.1.10:4040' };

const inputHost = createInputTestHost();

const withBox = (change: Partial<Device>): RokuView => ({
  ...NO_BOX,
  devices: [{ ...BOX, ...change }],
});

async function renderPage(view: RokuView, answers: Answers = {}): Promise<ModuleHost> {
  const host = moduleHost({ 'GET /roku': view, ...answers });
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <Host>
          <Suspense fallback="waiting">
            <RokuPage />
          </Suspense>
        </Host>
      </KitProvider>,
    );
  });
  await screen.findByText('roku.title');
  return host;
}

async function press(name: string) {
  inputHost.clearPressGuard();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

const field = (label: string) => screen.getByLabelText(label);

const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });

const sent = (host: ModuleHost, route: string) =>
  host.requests.filter((request) => request.route === route).map((request) => request.body);

const isDisabled = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';

beforeEach(() => {
  inputHost.clearPressGuard();
});

afterEach(cleanup);

describe('RokuPage', () => {
  it('names the address the channel will talk to and says no box answered', async () => {
    await renderPage(NO_BOX);

    expect(screen.getByText('roku.serverUrl {"url":"http://192.168.1.10:4040"}')).toBeTruthy();
    expect(screen.getByText('roku.noDevices')).toBeTruthy();
  });

  it('says when the server has no address a box could reach', async () => {
    await renderPage({ ...NO_BOX, serverUrl: null });

    expect(screen.getByText('roku.noLanAddress')).toBeTruthy();
  });

  it('scans the network again', async () => {
    const host = await renderPage(NO_BOX, { 'POST /roku/scan': NO_BOX });

    await press('roku.scan');

    await waitFor(() => expect(sent(host, 'POST /roku/scan')).toHaveLength(1));
  });
});

describe('the developer password', () => {
  it('is saved, then leaves the field', async () => {
    const host = await renderPage({ ...NO_BOX, hasPassword: false }, { 'PUT /roku': NO_BOX });

    expect(isDisabled('roku.save')).toBe(true);
    type('roku.password', 'secret');
    await press('roku.save');

    expect(await screen.findByText('roku.saved')).toBeTruthy();
    expect(sent(host, 'PUT /roku')).toEqual([{ password: 'secret' }]);
    expect(field('roku.password')).toHaveProperty('value', '');
  });
});

describe('a box added by hand', () => {
  it('is asked for at its address, then the field is empty again', async () => {
    const host = await renderPage(NO_BOX, { 'POST /roku/add': withBox({}) });

    expect(isDisabled('roku.add')).toBe(true);
    type('roku.address', '192.168.1.50');
    await press('roku.add');

    await waitFor(() => expect(sent(host, 'POST /roku/add')).toEqual([{ ip: '192.168.1.50' }]));
    expect(field('roku.address')).toHaveProperty('value', '');
  });
});

describe('a refusal', () => {
  it.each([
    ['the scan', 'POST /roku/scan', 'roku.scan'],
    ['the install', 'POST /roku/X1/install', 'roku.install'],
    ['the opening of the channel', 'POST /roku/X1/launch', 'roku.launch'],
  ])('of %s is said in the words of the server', async (_what, route, button) => {
    await renderPage(withBox({ install: { status: 'installed' } }), {
      [route]: new Error('The network is down'),
    });

    await press(button);

    expect(await screen.findByText('The network is down')).toBeTruthy();
  });

  it('of the password keeps what was typed', async () => {
    await renderPage(NO_BOX, { 'PUT /roku': new Error('The disk is full') });

    type('roku.password', 'secret');
    await press('roku.save');

    expect(await screen.findByText('The disk is full')).toBeTruthy();
    expect(screen.queryByText('roku.saved')).toBeNull();
    expect(field('roku.password')).toHaveProperty('value', 'secret');
  });

  it('of an address says that nothing answered there', async () => {
    await renderPage(NO_BOX, { 'POST /roku/add': new Error('refused') });

    type('roku.address', '192.168.1.99');
    await press('roku.add');

    expect(await screen.findByText('roku.addFailed')).toBeTruthy();
    expect(field('roku.address')).toHaveProperty('value', '192.168.1.99');
  });
});

describe('a box', () => {
  it('shows its name, or its model when it has none', async () => {
    await renderPage({
      ...NO_BOX,
      devices: [BOX, { ...BOX, serial: 'X2', name: '', model: 'Roku Express' }],
    });

    expect(screen.getByText('Salon')).toBeTruthy();
    expect(screen.getByText('Roku Express')).toBeTruthy();
    expect(screen.getByText('Roku Ultra · 192.168.1.50 · 14.0.4')).toBeTruthy();
  });

  it('gets the channel installed', async () => {
    const host = await renderPage(withBox({}), { 'POST /roku/X1/install': withBox({}) });

    await press('roku.install');

    await waitFor(() => expect(sent(host, 'POST /roku/X1/install')).toHaveLength(1));
  });

  it('opens the channel it has', async () => {
    const host = await renderPage(withBox({ install: { status: 'installed' } }), {
      'POST /roku/X1/launch': NO_BOX,
    });

    expect(screen.getByText('roku.installed')).toBeTruthy();
    await press('roku.launch');

    await waitFor(() => expect(sent(host, 'POST /roku/X1/launch')).toHaveLength(1));
  });

  it('cannot take the channel before the password is saved', async () => {
    await renderPage({ ...withBox({}), hasPassword: false });

    expect(screen.getByText('roku.needPassword')).toBeTruthy();
    expect(isDisabled('roku.install')).toBe(true);
    expect(screen.queryByRole('button', { name: 'roku.launch' })).toBeNull();
  });

  it('cannot take the channel outside developer mode', async () => {
    await renderPage(withBox({ developerEnabled: false }));

    expect(screen.getByText('roku.devModeOff')).toBeTruthy();
    expect(isDisabled('roku.install')).toBe(true);
  });

  it.each([
    ['password', 'roku.failedPassword'],
    ['The box is full', 'The box is full'],
  ])('says why an install failed: %s', async (message, said) => {
    await renderPage(withBox({ install: { status: 'failed', message } }));

    expect(screen.getByText('roku.failed')).toBeTruthy();
    expect(screen.getByText(said)).toBeTruthy();
  });

  it('says that an install goes on', async () => {
    await renderPage(withBox({ install: { status: 'installing' } }));

    expect(screen.getByText('roku.installing')).toBeTruthy();
  });
});
