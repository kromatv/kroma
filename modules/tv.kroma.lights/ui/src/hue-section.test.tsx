// @vitest-environment jsdom
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Bridge, HueGroup, Placed, Rule } from './api.gen';
import { HueSection } from './hue-section.component';

const inputHost = createInputTestHost();

const BRIDGE: Bridge = { id: '001788fffe123456', name: 'Hue Bridge', address: '192.168.1.20' };
const SALON_TV: Placed = { id: 'd1', name: 'Salon TV', room: 'Salon', seenAt: 1 };
const SALON: HueGroup = {
  id: 'salon-light',
  name: 'Salon lights',
  scenes: [{ id: 'relax', name: 'Relax' }],
};
const DIM: Rule = {
  id: 7,
  room: 'Salon',
  event: 'paused',
  light: 'salon-light',
  lightName: 'Salon lights',
  scene: null,
  sceneName: null,
  brightness: 40,
  seconds: 2,
};

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function click(element: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

const PAIRED: Answers = {
  'GET /hue/bridge': BRIDGE,
  'GET /hue/groups': { reachable: true, groups: [SALON] },
  'GET /rules': [DIM],
  'GET /devices': [SALON_TV],
};

async function render(answers: Answers) {
  const host = moduleHost(answers);
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <Host>
            <Suspense fallback="waiting">
              <HueSection serverNetwork />
            </Suspense>
          </Host>
        </I18nProvider>
      </KitProvider>,
    );
  });
  await screen.findByText('lights.hue');
  return host;
}

describe('HueSection, with a bridge paired', () => {
  it('lists each room with its rules, and removes one', async () => {
    const host = await render({ ...PAIRED, 'DELETE /rules/7': null });

    const rule =
      'lights.ruleDim {"event":"lights.event.paused","light":"Salon lights","seconds":2,"brightness":40}';
    expect(screen.getByText('Salon')).toBeTruthy();
    expect(screen.getByText(rule)).toBeTruthy();
    click(screen.getByRole('button', { name: 'lights.removeRule' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({ route: 'DELETE /rules/7', body: undefined }),
    );
  });

  it('gives a room the cinema rules on the lights it uses', async () => {
    const host = await render({ ...PAIRED, 'POST /rules/cinema': [DIM] });

    click(screen.getByRole('button', { name: 'lights.useCinema' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /rules/cinema',
        body: { room: 'Salon', light: 'salon-light', lightName: 'Salon lights' },
      }),
    );
  });

  it('adds a rule that sets a brightness when a title starts', async () => {
    const host = await render({ ...PAIRED, 'POST /rules': DIM });

    click(screen.getByRole('combobox', { name: /lights\.when/ }));
    click(screen.getByRole('option', { name: 'lights.event.started' }));
    click(screen.getByRole('button', { name: 'lights.addRule' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /rules',
        body: {
          room: 'Salon',
          event: 'started',
          light: 'salon-light',
          lightName: 'Salon lights',
          scene: null,
          sceneName: null,
          brightness: 100,
          seconds: 3,
        },
      }),
    );
  });

  it('adds a rule that recalls a scene of those lights', async () => {
    const host = await render({ ...PAIRED, 'POST /rules': new Error('lights.badRule') });

    click(screen.getByRole('combobox', { name: /lights\.when/ }));
    click(screen.getByRole('option', { name: 'lights.event.ended' }));
    click(screen.getByRole('combobox', { name: /lights\.then/ }));
    click(screen.getByRole('option', { name: 'lights.sceneNamed {"scene":"Relax"}' }));
    click(screen.getByRole('button', { name: 'lights.addRule' }));

    expect(await screen.findByText('lights.badRule')).toBeTruthy();
    expect(host.requests).toContainEqual({
      route: 'POST /rules',
      body: expect.objectContaining({
        event: 'ended',
        scene: 'relax',
        sceneName: 'Relax',
        brightness: null,
      }),
    });
  });

  it('says so when the bridge does not answer', async () => {
    await render({ ...PAIRED, 'GET /hue/groups': { reachable: false, groups: [] } });

    expect(screen.getByText('lights.bridgeUnreachable')).toBeTruthy();
  });

  it('names the television a bridge in another home is reached through', async () => {
    await render({
      ...PAIRED,
      'GET /hue/bridge': { ...BRIDGE, television: 'd1', televisionName: 'Salon TV' },
    });

    expect(screen.getByText('lights.pairedThrough {"television":"Salon TV"}')).toBeTruthy();
  });

  it('asks for a room when no television has one', async () => {
    await render({ ...PAIRED, 'GET /devices': [{ ...SALON_TV, room: null }] });

    expect(screen.getByText('lights.noRooms')).toBeTruthy();
  });

  it('says when a room has no rule yet', async () => {
    await render({ ...PAIRED, 'GET /rules': [] });

    expect(screen.getByText('lights.noRules')).toBeTruthy();
  });

  it('unpairs the bridge', async () => {
    const host = await render({ ...PAIRED, 'DELETE /hue/bridge': null });

    click(screen.getByRole('button', { name: 'lights.unpair' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({ route: 'DELETE /hue/bridge', body: undefined }),
    );
  });
});
