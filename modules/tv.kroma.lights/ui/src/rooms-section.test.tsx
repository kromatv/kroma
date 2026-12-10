// @vitest-environment jsdom
import { type Answers, moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Bridge, HueGroup, Placed, Rule } from './api.gen';
import { RoomsSection } from './rooms-section.component';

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
  seconds: 1,
};

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

function click(element: HTMLElement) {
  inputHost.clearPressGuard();
  fireEvent.click(element);
}

interface Home {
  bridge?: Bridge | null;
  devices?: readonly Placed[];
  rules?: readonly Rule[];
}

async function render(home: Home, answers: Answers = {}) {
  const host = moduleHost({ 'GET /hue/groups': { reachable: true, groups: [SALON] }, ...answers });
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <Host>
            <Suspense fallback="waiting">
              <RoomsSection
                bridge={home.bridge === undefined ? BRIDGE : home.bridge}
                devices={home.devices ?? [SALON_TV]}
                rules={home.rules ?? [DIM]}
              />
            </Suspense>
          </Host>
        </I18nProvider>
      </KitProvider>,
    );
  });
  await waitFor(() => expect(screen.queryByText('waiting')).toBeNull());
  return host;
}

function setMoment(index: number) {
  const buttons = screen.getAllByRole('button', { name: 'lights.setMoment' });
  const button = buttons[index];
  if (!button) {
    throw new Error(`no moment ${index}`);
  }
  click(button);
  return within(screen.getByRole('dialog'));
}

describe('RoomsSection', () => {
  it('waits for a bridge before showing any room', async () => {
    await render({ bridge: null });

    expect(screen.getByText('lights.roomsLocked')).toBeTruthy();
  });

  it('says so when the bridge does not answer', async () => {
    await render({}, { 'GET /hue/groups': { reachable: false, groups: [] } });

    expect(screen.getByText('lights.bridgeUnreachable')).toBeTruthy();
  });

  it('asks for a room when no television has one', async () => {
    await render({ devices: [{ ...SALON_TV, room: null }] });

    expect(screen.getByText('lights.noRooms')).toBeTruthy();
  });

  it('shows what each moment does and removes a rule', async () => {
    const host = await render({}, { 'DELETE /rules/7': null });

    expect(screen.getByText('Salon')).toBeTruthy();
    expect(screen.getByText('Salon TV')).toBeTruthy();
    expect(
      screen.getByText('lights.effect.dim {"light":"Salon lights","seconds":1,"brightness":40}'),
    ).toBeTruthy();
    expect(screen.getAllByText('lights.nothingChanges')).toHaveLength(5);
    click(screen.getByRole('button', { name: 'lights.removeRule' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({ route: 'DELETE /rules/7', body: undefined }),
    );
  });

  it('offers the cinema rules to a room with none, on the lights it uses', async () => {
    const host = await render({ rules: [] }, { 'POST /rules/cinema': [DIM] });

    expect(screen.getByText('lights.cinemaTitle')).toBeTruthy();
    click(screen.getByRole('button', { name: 'lights.useCinema' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'POST /rules/cinema',
        body: { room: 'Salon', light: 'salon-light', lightName: 'Salon lights' },
      }),
    );
  });

  it('dims the lights when a title starts, from the blank moment', async () => {
    const host = await render({ rules: [] }, { 'POST /rules': DIM });

    const dialog = setMoment(0);
    click(dialog.getByRole('button', { name: 'lights.save' }));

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
          brightness: 20,
          seconds: 3,
        },
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('replaces what a moment did with the scene picked', async () => {
    const host = await render({}, { 'POST /rules': DIM, 'DELETE /rules/7': null });

    const dialog = setMoment(1);
    click(dialog.getByRole('radio', { name: 'lights.effectScene' }));
    click(dialog.getByRole('radio', { name: 'lights.instantly' }));
    click(dialog.getByRole('button', { name: 'lights.save' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({ route: 'DELETE /rules/7', body: undefined }),
    );
    expect(host.requests).toContainEqual({
      route: 'POST /rules',
      body: expect.objectContaining({
        event: 'paused',
        scene: 'relax',
        sceneName: 'Relax',
        brightness: null,
        seconds: 0,
      }),
    });
  });

  it('keeps the dialog open and says why a rule was refused', async () => {
    const host = await render({}, { 'POST /rules': new Error('lights.badRule') });

    const dialog = setMoment(5);
    click(dialog.getByRole('radio', { name: 'lights.effectOff' }));
    click(dialog.getByRole('button', { name: 'lights.save' }));

    expect(await dialog.findByText('lights.badRule')).toBeTruthy();
    expect(host.requests).toContainEqual({
      route: 'POST /rules',
      body: expect.objectContaining({ event: 'stopped', brightness: 0 }),
    });
    expect(host.requests).not.toContainEqual({ route: 'DELETE /rules/7', body: undefined });
  });
});
