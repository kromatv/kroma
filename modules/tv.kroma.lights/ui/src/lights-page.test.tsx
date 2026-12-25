// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Automation, Placed } from './api.gen';
import LightsPage from './lights-page.component';
import { click, onStage } from './stage.fixture';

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

const renderPage = (answers: Answers) =>
  onStage(<LightsPage />, {
    'GET /account': { serverNetwork: true },
    'GET /automation': NOTHING_SET,
    'GET /hue/bridge': null,
    'GET /hue/televisions': [],
    'GET /rules': [],
    ...answers,
  });

const press = (name: string) => click(screen.getByRole('button', { name }));

afterEach(cleanup);

describe('LightsPage', () => {
  it('says no television has played anything yet', async () => {
    await renderPage({ 'GET /devices': [] });

    expect(screen.getByText('lights.noDevices')).toBeTruthy();
  });

  it('points a new account at the first of the three steps', async () => {
    await renderPage({ 'GET /devices': [] });

    expect(screen.getByText('lights.intro.todo')).toBeTruthy();
    expect(screen.getByText('lights.progress {"step":1}')).toBeTruthy();
    expect(screen.getByText('lights.roomsLocked')).toBeTruthy();
  });

  it('says all is ready once a room has a rule', async () => {
    await renderPage({
      'GET /hue/bridge': { id: 'b1', name: 'Hue Bridge', address: '192.168.1.20' },
      'GET /hue/groups': { reachable: true, groups: [] },
      'GET /devices': [{ ...SALON, room: 'Salon' }],
      'GET /rules': [
        {
          id: 1,
          room: 'Salon',
          event: 'started',
          light: 'g1',
          lightName: 'Salon',
          brightness: 10,
          seconds: 3,
        },
      ],
    });

    expect(screen.getByText('lights.intro.ready')).toBeTruthy();
    expect(screen.getByText('lights.ready')).toBeTruthy();
  });

  it('gives a television the room typed for it', async () => {
    const host = await renderPage({ 'GET /devices': [SALON], 'PUT /devices/room': null });

    expect(screen.queryByRole('button', { name: 'lights.save' })).toBeNull();
    fireEvent.change(screen.getByLabelText('lights.room'), { target: { value: 'Salon' } });
    press('lights.save');

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'PUT /devices/room',
        body: { id: 'd1', room: 'Salon' },
      }),
    );
  });

  it('says which webhook took the test event and which did not', async () => {
    await renderPage({
      'GET /devices': [SALON],
      'POST /rehearse': [
        { to: 'home-assistant', delivered: true },
        { to: 'webhook', delivered: false },
        { to: 'mqtt', delivered: true },
      ],
    });

    press('lights.automationOpen');
    press('lights.rehearse');

    expect(await screen.findByText('lights.delivered {"to":"lights.homeAssistant"}')).toBeTruthy();
    expect(screen.getByText('lights.undelivered {"to":"lights.webhook"}')).toBeTruthy();
    expect(screen.getByText('lights.delivered {"to":"lights.mqtt"}')).toBeTruthy();
  });

  it('asks for a webhook when none is set', async () => {
    await renderPage({ 'GET /devices': [], 'POST /rehearse': [] });

    press('lights.automationOpen');
    press('lights.rehearse');

    expect(await screen.findByText('lights.noDestination')).toBeTruthy();
  });
});

describe('LightsPage, home automation', () => {
  it('saves the webhooks typed and keeps the password when left blank', async () => {
    const host = await renderPage({
      'GET /devices': [],
      'GET /automation': { ...NOTHING_SET, mqttBroker: 'mqtt://nas', mqttPasswordSet: true },
      'PUT /automation': null,
    });

    expect(screen.getByText('lights.automationSet {"names":"lights.mqttTitle"}')).toBeTruthy();
    press('lights.automationOpen');
    fireEvent.change(screen.getByLabelText('settings.homeAssistantUrl'), {
      target: { value: 'http://homeassistant.local:8123/api/webhook/kroma' },
    });
    press('lights.save');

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
    await renderPage({ 'GET /devices': [], 'GET /account': { serverNetwork: false } });

    expect(screen.getByText('lights.publicOnly')).toBeTruthy();
    press('lights.automationOpen');
    expect(screen.getByText('lights.homeAssistantPublicHelp')).toBeTruthy();
    expect(screen.queryByLabelText('settings.mqttBroker')).toBeNull();
  });

  it('says why an address was refused', async () => {
    await renderPage({
      'GET /devices': [],
      'GET /account': { serverNetwork: false },
      'PUT /automation': new Error('lights.localAddress'),
    });

    press('lights.automationOpen');
    fireEvent.change(screen.getByLabelText('settings.webhookUrl'), {
      target: { value: 'http://192.168.1.4/hook' },
    });
    press('lights.save');

    expect(await screen.findByText('lights.localAddress')).toBeTruthy();
  });
});
