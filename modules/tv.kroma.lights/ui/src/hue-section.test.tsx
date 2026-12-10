// @vitest-environment jsdom
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Bridge } from './api.gen';
import { HueSection } from './hue-section.component';

const inputHost = createInputTestHost();

const BRIDGE: Bridge = { id: '001788fffe123456', name: 'Hue Bridge', address: '192.168.1.20' };

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function click(element: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

async function render(bridge: Bridge | null, answers: Answers = {}) {
  const host = moduleHost({ 'GET /hue/televisions': [], ...answers });
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <ConfirmHost>
            <Host>
              <Suspense fallback="waiting">
                <HueSection bridge={bridge} serverNetwork />
              </Suspense>
            </Host>
          </ConfirmHost>
        </I18nProvider>
      </KitProvider>,
    );
  });
  await waitFor(() => expect(screen.queryByText('waiting')).toBeNull());
  return host;
}

describe('HueSection', () => {
  it('shows the bridge paired, connected, at its address', async () => {
    await render(BRIDGE);

    expect(screen.getByText('Hue Bridge')).toBeTruthy();
    expect(screen.getByText('lights.connected')).toBeTruthy();
    expect(screen.getByText('192.168.1.20')).toBeTruthy();
  });

  it('names the television a bridge in another home is reached through', async () => {
    await render({ ...BRIDGE, television: 'd1', televisionName: 'Salon TV' });

    expect(
      screen.getByText('lights.pairedThrough {"address":"192.168.1.20","television":"Salon TV"}'),
    ).toBeTruthy();
  });

  it('offers to pair a bridge while none is', async () => {
    await render(null);

    expect(screen.getByText('lights.pressTitle')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'lights.search' })).toBeTruthy();
  });

  it('unpairs the bridge once the unpairing is confirmed', async () => {
    const host = await render(BRIDGE, { 'DELETE /hue/bridge': null });

    click(screen.getByRole('button', { name: 'lights.unpair' }));
    expect(await screen.findByText('lights.unpairHint')).toBeTruthy();
    click(within(screen.getByRole('dialog')).getByRole('button', { name: 'lights.unpair' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({ route: 'DELETE /hue/bridge', body: undefined }),
    );
  });

  it('keeps the bridge when the unpairing is cancelled', async () => {
    const host = await render(BRIDGE, { 'DELETE /hue/bridge': null });

    click(screen.getByRole('button', { name: 'lights.unpair' }));
    click(await screen.findByRole('button', { name: 'lights.cancel' }));

    await waitFor(() => expect(screen.queryByText('lights.unpairHint')).toBeNull());
    expect(host.requests).not.toContainEqual({ route: 'DELETE /hue/bridge', body: undefined });
  });
});
