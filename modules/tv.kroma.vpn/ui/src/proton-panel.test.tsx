// @vitest-environment jsdom

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProtonPanel } from './proton-panel.component';
import { isHeld, open, press, pressOn, settle } from './stage.fixture';

const PLAIN = '[Interface]\nPrivateKey = k\n[Peer]\nPublicKey = p\nEndpoint = 192.0.2.4:51820';
const FORWARDING = `# CH#3\n# NAT-PMP (Port Forwarding) = on\n${PLAIN}\n`;

const onSave = vi.fn();

const panel = () => open(<ProtonPanel busy={false} onSave={onSave} />);

async function drop(...files: readonly (readonly [string, string])[]) {
  fireEvent.drop(screen.getByRole('button', { name: /vpn\.protonDrop/ }), {
    dataTransfer: { files: files.map(([name, text]) => new File([text], name)) },
  });
  await settle();
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('connecting through Proton', () => {
  it('walks to the generator, and waits for a file before it can connect', async () => {
    const opened = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await panel();

    await pressOn(screen.getByRole('link', { name: 'vpn.protonOpen' }));

    expect(opened).toHaveBeenCalledExactlyOnceWith('https://account.protonvpn.com/downloads');
    expect(screen.getByText('vpn.protonStep3')).toBeTruthy();
    expect(isHeld('vpn.connect')).toBe(true);
  });

  it('numbers its steps from one', async () => {
    await panel();

    expect(screen.getAllByText(/^\d$/).map((step) => step.textContent)).toEqual(['1', '2', '3']);
  });

  it('names what each dropped file reaches', async () => {
    await panel();

    await drop(['swiss.conf', FORWARDING], ['other.conf', PLAIN]);

    expect(screen.getByText('vpn.protonFiles {"count":2}')).toBeTruthy();
    expect(
      screen.getByText('vpn.protonDetected {"server":"CH#3"} · vpn.protonPortForwarding'),
    ).toBeTruthy();
    expect(screen.getByText('other.conf')).toBeTruthy();
  });

  it('never shows the text of a dropped file', async () => {
    await panel();

    await drop(['other.conf', PLAIN]);

    expect(document.body.textContent).not.toContain('PrivateKey');
  });

  it('hands every config over, trimmed', async () => {
    await panel();

    await drop(['swiss.conf', FORWARDING], ['other.conf', PLAIN]);
    await press('vpn.connect');

    expect(onSave).toHaveBeenCalledWith([FORWARDING.trim(), PLAIN]);
  });

  it('refuses the whole drop when one file is not a config', async () => {
    await panel();

    await drop(['other.conf', PLAIN], ['notes.conf', 'hello']);

    expect(screen.getByText('vpn.invalidConfig')).toBeTruthy();
    expect(screen.queryByText(/vpn\.protonFiles/)).toBeNull();
    expect(isHeld('vpn.connect')).toBe(true);
  });

  it('refuses a file too large to be a config', async () => {
    await panel();

    await drop(['huge.conf', 'x'.repeat(16 * 1024 + 1)]);

    expect(screen.getByText('vpn.invalidConfig')).toBeTruthy();
  });

  it('forgets a refusal once a good file is dropped', async () => {
    await panel();

    await drop(['notes.conf', 'hello']);
    await drop(['other.conf', PLAIN]);

    expect(screen.queryByText('vpn.invalidConfig')).toBeNull();
    expect(isHeld('vpn.connect')).toBe(false);
  });
});
