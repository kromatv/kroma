// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VpnProvider } from './schemas';
import { fill, isHeld, open, press, pressOn, settle } from './stage.fixture';
import { VpnConfigDialog } from './vpn-config-dialog.component';
import { MULLVAD, PLACES, PROTON } from './vpn.fixture';

const CONFIG = '[Interface]\nPrivateKey = k\n[Peer]\nPublicKey = p\nEndpoint = 192.0.2.4:51820';
const SAVED = { 'PUT /vpn': { ok: true, wgConfigured: true } };

const onClose = vi.fn();
const onSaved = vi.fn();

interface Setup {
  provider?: VpnProvider | null;
  configured?: boolean;
  answers?: Answers;
}

const dialog = ({ provider = null, configured = false, answers = {} }: Setup = {}) =>
  open(
    <VpnConfigDialog
      provider={provider}
      configured={configured}
      onClose={onClose}
      onSaved={onSaved}
    />,
    { 'GET /vpn/mullvad/locations': PLACES, ...answers },
  );

const chosen = () => screen.getByRole('radio', { checked: true }).textContent;
const choose = (name: string) => pressOn(screen.getByRole('radio', { name }));

async function paste(answers: Answers, text = CONFIG) {
  const host = await dialog({ configured: true, answers });
  fill('vpn.modalTitle', text);
  return host;
}

function expectDone() {
  expect(onSaved).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('choosing how the tunnel connects', () => {
  it.each([
    ['Mullvad on a server with no tunnel', {}, 'vpn.providerMullvad'],
    ['the provider in use', { provider: PROTON, configured: true }, 'vpn.providerProton'],
    ['a pasted config when no provider is known', { configured: true }, 'vpn.providerOther'],
  ])('opens on %s', async (_, setup, provider) => {
    await dialog(setup);

    expect(chosen()).toBe(provider);
  });

  it('offers to remove a config only when there is one', async () => {
    await dialog();

    expect(screen.queryByRole('button', { name: 'vpn.removeConfig' })).toBeNull();
  });
});

describe('pasting a WireGuard config', () => {
  it('saves it trimmed, then closes', async () => {
    const host = await paste(SAVED, `\n${CONFIG}\n`);

    await press('vpn.connect');

    expect(host.requests.at(-1)).toEqual({
      route: 'PUT /vpn',
      body: { wgConfig: CONFIG, localPort: null },
    });
    expectDone();
  });

  it('refuses text that is not one', async () => {
    await paste(SAVED, 'hello');

    expect(screen.getByText('vpn.invalidConfig')).toBeTruthy();
    expect(isHeld('vpn.connect')).toBe(true);
  });

  it('says nothing of an empty field', async () => {
    await paste(SAVED, '  ');

    expect(screen.queryByText('vpn.invalidConfig')).toBeNull();
    expect(isHeld('vpn.connect')).toBe(true);
  });

  it('stays open with what the server said when it is refused', async () => {
    await paste({ 'PUT /vpn': new Error('the bridge is down') });

    await press('vpn.connect');

    expect(screen.getByText('the bridge is down')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('connecting through a provider', () => {
  it('keeps the dropped Proton files and uses the first one', async () => {
    const host = await dialog({ answers: { 'POST /vpn/saved': { saved: [] } } });

    await choose('vpn.providerProton');
    fireEvent.drop(screen.getByRole('button', { name: /vpn\.protonDrop/ }), {
      dataTransfer: { files: [new File([CONFIG], 'swiss.conf')] },
    });
    await settle();
    await press('vpn.connect');

    expect(host.requests.at(-1)).toEqual({
      route: 'POST /vpn/saved',
      body: { configs: [CONFIG], use: true },
    });
    expectDone();
  });

  it('closes once Mullvad took the server to another place', async () => {
    await dialog({
      provider: MULLVAD,
      configured: true,
      answers: { 'POST /vpn/mullvad': { provider: MULLVAD } },
    });

    await press('vpn.mullvadSwitch');

    expectDone();
  });
});

describe('removing the config', () => {
  it('signs the server out of Mullvad', async () => {
    const host = await dialog({
      provider: MULLVAD,
      configured: true,
      answers: { 'DELETE /vpn/mullvad': null },
    });

    await press('vpn.removeConfig');

    expect(host.requests.at(-1)?.route).toBe('DELETE /vpn/mullvad');
    expectDone();
  });

  it('empties any other config', async () => {
    const host = await dialog({ provider: PROTON, configured: true, answers: SAVED });

    await press('vpn.removeConfig');

    expect(host.requests.at(-1)).toEqual({
      route: 'PUT /vpn',
      body: { wgConfig: '', localPort: null },
    });
    expectDone();
  });

  it('says it failed when the server says nothing', async () => {
    await dialog({ provider: PROTON, configured: true });

    await press('vpn.removeConfig');

    expect(screen.getByText('requests.actionFailed')).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
