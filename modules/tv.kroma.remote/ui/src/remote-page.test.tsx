// @vitest-environment jsdom
import { type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteAccessView } from './api.gen';
import { LICENSED, VIEW } from './plus.fixture';
import RemotePage from './remote-page.component';

const inputHost = createInputTestHost();

function answering(view: RemoteAccessView): ModuleHost {
  return moduleHost({ 'GET /plus': LICENSED, 'GET /remote': view, 'PUT /remote': view });
}

async function renderPage(host: ModuleHost = answering(VIEW)) {
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <Host>
        <KitProvider config={{ entry: { physicalKeyboard: true } }}>
          <Suspense fallback="waiting">
            <RemotePage />
          </Suspense>
        </KitProvider>
      </Host>,
    );
  });
  await screen.findByText('admin.customUrl');
  return host;
}

const address = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'admin.customUrl' });

const save = (section: 'address' | 'tunnel') => {
  const buttons = screen.getAllByRole('button', { name: 'common.save' });
  fireEvent.click(buttons.at(section === 'address' ? 0 : 1) ?? document.body);
};

beforeEach(() => {
  inputHost.clearPressGuard();
});

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
});

function isBefore(first: string, second: string) {
  const order = screen.getByText(first).compareDocumentPosition(screen.getByText(second));
  return (order & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

describe('RemotePage', () => {
  it('starts with KROMA+ for somebody who came to turn on the licence they bought', async () => {
    history.replaceState(null, '', '/#plus=KROMA-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE');

    await renderPage();

    expect(isBefore('KROMA+', 'admin.customUrl')).toBe(true);
  });

  it('keeps KROMA+ among the other ways in otherwise', async () => {
    await renderPage();

    expect(isBefore('admin.remoteDirect', 'KROMA+')).toBe(true);
    expect(isBefore('KROMA+', 'admin.remoteManaged')).toBe(true);
  });

  it('offers no tunnel to a server that has none', async () => {
    await renderPage(answering({ ...VIEW, hasToken: false }));

    expect(screen.queryByText('admin.remoteManaged')).toBeNull();
    expect(screen.queryByText('admin.remoteLogs')).toBeNull();
    expect(screen.queryByText('admin.remoteConnected')).toBeNull();
    expect(screen.getByText('admin.remoteDirect')).toBeTruthy();
  });

  it('says that the tunnel of a server that has one will go', async () => {
    await renderPage();

    expect(screen.getByText('admin.remoteManagedHint')).toBeTruthy();
  });

  it('keeps showing a tunnel that is on though its token is gone', async () => {
    await renderPage(answering({ ...VIEW, enabled: true, hasToken: false }));

    expect(screen.getByText('admin.remoteManaged')).toBeTruthy();
  });

  it('opens Cloudflare for a new token', async () => {
    const opened = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderPage();

    fireEvent.click(screen.getByRole('link', { name: 'admin.remoteGetToken' }));

    expect(opened).toHaveBeenCalledExactlyOnceWith(
      'https://one.dash.cloudflare.com/?to=/:account/networks/tunnels',
    );
  });

  it('shows the stored address and the live connector', async () => {
    await renderPage();

    expect(address().value).toBe('https://tv.example.org');
    expect(screen.getAllByText('admin.remoteConnected')).toHaveLength(2);
    expect(screen.getByText('connected to edge')).toBeTruthy();
    expect(screen.getByText('cloudflared version 2026.10.7')).toBeTruthy();
  });

  it('says the binary is missing and that the connector has no logs yet', async () => {
    const status = {
      ...VIEW.status,
      running: false,
      connections: 0,
      binaryFound: false,
      logs: [],
    };

    await renderPage(answering({ ...VIEW, status }));

    expect(screen.getByText('admin.remoteBinaryMissing')).toBeTruthy();
    expect(screen.getByText('admin.remoteNoLogs')).toBeTruthy();
    expect(screen.getAllByText('admin.remoteDisconnected')).toHaveLength(2);
  });

  it('shows a connector on its way up', async () => {
    const status = { ...VIEW.status, running: false, connecting: true, connections: 0 };

    await renderPage(answering({ ...VIEW, status }));

    expect(screen.getAllByText('admin.remoteConnecting')).toHaveLength(2);
  });

  it('shows a running connector as connecting until Cloudflare registers it', async () => {
    const status = { ...VIEW.status, connections: 0 };

    await renderPage(answering({ ...VIEW, status }));

    expect(screen.getAllByText('admin.remoteConnecting')).toHaveLength(2);
    expect(screen.queryByText('admin.remoteConnected')).toBeNull();
  });

  it('shows a connector Cloudflare refuses, with the reason it gave', async () => {
    const status = {
      ...VIEW.status,
      connections: 0,
      refusal: 'Unauthorized: Invalid tunnel secret',
    };

    await renderPage(answering({ ...VIEW, status }));

    expect(screen.getAllByText('admin.remoteRefused')).toHaveLength(2);
    expect(
      screen.getByText('admin.remoteRefusedHint {"reason":"Unauthorized: Invalid tunnel secret"}'),
    ).toBeTruthy();
  });

  it('saves the address and leaves the tunnel as it is', async () => {
    const host = await renderPage(answering({ ...VIEW, enabled: true }));

    fireEvent.change(address(), { target: { value: 'https://films.example.org' } });
    save('address');

    expect(await screen.findByText('admin.remoteSaved')).toBeTruthy();
    expect(host.requests).toContainEqual({
      route: 'PUT /remote',
      body: { enabled: true, url: 'https://films.example.org' },
    });
  });

  it('saves the tunnel with a blank token, which keeps the stored one', async () => {
    const host = await renderPage();

    save('tunnel');

    expect(await screen.findByText('admin.remoteSaved')).toBeTruthy();
    expect(host.requests).toContainEqual({
      route: 'PUT /remote',
      body: { enabled: false, url: 'https://tv.example.org', token: '' },
    });
  });

  it('says nothing was saved when the server refuses', async () => {
    const host = moduleHost({
      'GET /plus': LICENSED,
      'GET /remote': VIEW,
      'PUT /remote': new Error('refused'),
    });
    await renderPage(host);

    save('tunnel');

    await waitFor(() => expect(host.requests.at(-1)?.route).toBe('PUT /remote'));
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByText('admin.remoteSaved')).toBeNull();
  });

  it('asks for the port as soon as the direct way in is switched on', async () => {
    const host = await renderPage();

    fireEvent.click(screen.getByRole('switch', { name: 'admin.remoteDirectEnable' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'PUT /remote',
        body: { enabled: false, url: 'https://tv.example.org', direct: true },
      }),
    );
  });

  it('shows the direct way in as on once a licence turned it on', async () => {
    const answers = { 'GET /plus': LICENSED, 'GET /remote': VIEW };
    await renderPage(moduleHost(answers));
    const off = screen.getByRole('switch', { name: 'admin.remoteDirectEnable' });
    expect(off.getAttribute('aria-checked')).toBe('false');

    answers['GET /remote'] = { ...VIEW, direct: true };

    const on = { name: 'admin.remoteDirectEnable', checked: true };
    await screen.findByRole('switch', on, { timeout: 6000 });
  });

  it('shows the direct way in as off at once while the server is still saving it', async () => {
    const host = await renderPage(answering({ ...VIEW, direct: true }));

    fireEvent.click(screen.getByRole('switch', { name: 'admin.remoteDirectEnable' }));

    const off = { name: 'admin.remoteDirectEnable', checked: false };
    expect(screen.getByRole('switch', off)).toBeTruthy();
    await waitFor(() => expect(host.requests.at(-1)?.route).toBe('GET /remote'));
  });

  it('saves as soon as the connector is switched on', async () => {
    const host = await renderPage();

    fireEvent.click(screen.getByRole('switch', { name: 'admin.enableRemoteAccess' }));

    await waitFor(() =>
      expect(host.requests).toContainEqual({
        route: 'PUT /remote',
        body: { enabled: true, url: 'https://tv.example.org', token: '' },
      }),
    );
  });
});
