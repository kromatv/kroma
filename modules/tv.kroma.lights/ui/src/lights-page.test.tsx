// @vitest-environment jsdom
import { type Answers, type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Placed } from './api.gen';
import LightsPage from './lights-page.component';

const SALON: Placed = { id: 'd1', name: 'Salon TV', room: null, seenAt: 1 };

const inputHost = createInputTestHost();

const unpaired = (answers: Answers) =>
  moduleHost({ 'GET /hue/bridge': null, 'GET /hue/televisions': [], ...answers });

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
    fireEvent.click(screen.getByRole('button', { name: 'lights.save' }));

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
