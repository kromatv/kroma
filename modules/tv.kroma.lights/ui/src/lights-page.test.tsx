// @vitest-environment jsdom
import { type Answers, type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Automation, Placed } from './api.gen';
import LightsPage from './lights-page.component';

const SALON: Placed = { id: 'd1', name: 'Salon TV', room: null, seenAt: 1 };
const NOTHING_SET: Automation = {
  homeAssistantUrl: null,
  webhookUrl: null,
  mqttBroker: null,
  mqttUser: null,
  mqttPasswordSet: false,
  mqttTopic: null,
  sendTitle: false,
};

const inputHost = createInputTestHost();

const unpaired = (answers: Answers) =>
  moduleHost({
    'GET /account': { serverNetwork: true },
    'GET /automation': NOTHING_SET,
    'GET /hue/bridge': null,
    'GET /hue/televisions': [],
    ...answers,
  });

async function renderPage(host: ModuleHost) {
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <Host>
            <Suspense fallback="waiting">
              <LightsPage />
            </Suspense>
          </Host>
        </I18nProvider>
      </KitProvider>,
    );
  });
  await screen.findByText('lights.title');
  return host;
}

function save(which: 'room' | 'automation'): HTMLElement {
  const button = screen
    .getAllByRole('button', { name: 'lights.save' })
    .at(which === 'room' ? 0 : -1);
  if (!button) {
    throw new Error(`no ${which} save button`);
  }
  return button;
}

beforeEach(() => {
  inputHost.clearPressGuard();
});

afterEach(cleanup);

describe('LightsPage', () => {
  it('says no television has played anything yet', async () => {
    await renderPage(unpaired({ 'GET /devices': [] }));

    expect(screen.getByText('lights.noDevices')).toBeTruthy();
  });

  it('gives a television the room typed for it', async () => {
    const host = await renderPage(
      unpaired({ 'GET /devices': [SALON], 'PUT /devices/d1/room': null }),
    );

    fireEvent.change(screen.getByLabelText('lights.room'), { target: { value: 'Salon' } });
    fireEvent.click(save('room'));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'PUT /devices/d1/room',
        body: { room: 'Salon' },
      }),
    );
  });

  it('says which webhook took the test event and which did not', async () => {
    await renderPage(
      unpaired({
        'GET /devices': [SALON],
        'POST /rehearse': [
          { to: 'home-assistant', delivered: true },
          { to: 'webhook', delivered: false },
          { to: 'mqtt', delivered: true },
        ],
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'lights.rehearse' }));

    expect(await screen.findByText('lights.delivered {"to":"lights.homeAssistant"}')).toBeTruthy();
    expect(screen.getByText('lights.undelivered {"to":"lights.webhook"}')).toBeTruthy();
    expect(screen.getByText('lights.delivered {"to":"lights.mqtt"}')).toBeTruthy();
  });

  it('asks for a webhook when none is set', async () => {
    await renderPage(unpaired({ 'GET /devices': [], 'POST /rehearse': [] }));

    fireEvent.click(screen.getByRole('button', { name: 'lights.rehearse' }));

    expect(await screen.findByText('lights.noDestination')).toBeTruthy();
  });
});

describe('LightsPage, home automation', () => {
  it('saves the webhooks typed and keeps the password when left blank', async () => {
    const host = await renderPage(
      unpaired({
        'GET /devices': [],
        'GET /automation': { ...NOTHING_SET, mqttBroker: 'mqtt://nas', mqttPasswordSet: true },
        'PUT /automation': null,
      }),
    );

    fireEvent.change(screen.getByLabelText('settings.homeAssistantUrl'), {
      target: { value: 'http://homeassistant.local:8123/api/webhook/kroma' },
    });
    fireEvent.click(save('automation'));

    expect(screen.getByText('lights.passwordKept')).toBeTruthy();
    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'PUT /automation',
        body: {
          homeAssistantUrl: 'http://homeassistant.local:8123/api/webhook/kroma',
          webhookUrl: '',
          mqttBroker: 'mqtt://nas',
          mqttUser: '',
          mqttPassword: null,
          mqttTopic: '',
          sendTitle: false,
        },
      }),
    );
  });

  it('offers no broker and asks for public addresses to an account that does not manage the server', async () => {
    await renderPage(unpaired({ 'GET /devices': [], 'GET /account': { serverNetwork: false } }));

    expect(screen.getByText('lights.publicOnly')).toBeTruthy();
    expect(screen.getByText('lights.homeAssistantPublicHelp')).toBeTruthy();
    expect(screen.queryByLabelText('settings.mqttBroker')).toBeNull();
  });

  it('says why an address was refused', async () => {
    await renderPage(
      unpaired({
        'GET /devices': [],
        'GET /account': { serverNetwork: false },
        'PUT /automation': new Error('lights.localAddress'),
      }),
    );

    fireEvent.change(screen.getByLabelText('settings.webhookUrl'), {
      target: { value: 'http://192.168.1.4/hook' },
    });
    fireEvent.click(save('automation'));

    expect(await screen.findByText('lights.localAddress')).toBeTruthy();
  });
});
