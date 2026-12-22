// @vitest-environment jsdom
import { type ModuleHost, moduleHost } from '@kromatv/module-sdk/testing';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DirectStatus, RemoteAccessView } from './api.gen';
import RemotePage from './remote-page.component';

const VIEW: RemoteAccessView = {
  enabled: false,
  url: 'https://tv.example.org',
  hasToken: true,
  status: {
    running: true,
    connecting: false,
    connections: 2,
    binaryFound: true,
    binaryVersion: 'cloudflared version 2026.10.7',
    logs: ['connected to edge'],
  },
  direct: false,
  directStatus: { state: 'off', behindAnotherRouter: false },
};

const inputHost = createInputTestHost();

function answering(view: RemoteAccessView): ModuleHost {
  return moduleHost({ 'GET /remote': view, 'PUT /remote': view });
}

async function renderPage(host: ModuleHost = answering(VIEW)) {
  const Host = host.wrapper;
  await act(async () => {
    inputHost.render(
      <Host>
        <Suspense fallback="waiting">
          <RemotePage />
        </Suspense>
      </Host>,
    );
  });
  await screen.findByText('admin.remoteManaged');
  return host;
}

beforeEach(() => {
  inputHost.clearPressGuard();
});

afterEach(cleanup);

describe('RemotePage', () => {
  it('shows the stored address and the live connector', async () => {
    await renderPage();

    expect(screen.getByText('https://tv.example.org')).toBeTruthy();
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

  it('saves the address with a blank token, which keeps the stored one', async () => {
    const host = await renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

    expect(await screen.findByText('admin.remoteSaved')).toBeTruthy();
    expect(host.requests).toContainEqual({
      route: 'PUT /remote',
      body: { enabled: false, url: 'https://tv.example.org', token: '' },
    });
  });

  it('says nothing was saved when the server refuses', async () => {
    const host = moduleHost({ 'GET /remote': VIEW, 'PUT /remote': new Error('refused') });
    await renderPage(host);

    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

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

  it('shows the address the router forwards, and a router that stands behind another', async () => {
    const directStatus: DirectStatus = {
      state: 'open',
      address: '192.168.0.10:4443',
      behindAnotherRouter: true,
    };

    await renderPage(answering({ ...VIEW, direct: true, directStatus }));

    expect(screen.getByText('admin.remoteDirectOpen')).toBeTruthy();
    expect(
      screen.getByText('admin.remoteDirectAddress {"address":"https://192.168.0.10:4443"}'),
    ).toBeTruthy();
    expect(screen.getByText('admin.remoteDirectBehind')).toBeTruthy();
  });

  it('says why no port is open, with what the router answered', async () => {
    const directStatus: DirectStatus = {
      state: 'refused',
      behindAnotherRouter: false,
      detail: 'Action not authorized (606)',
    };

    await renderPage(answering({ ...VIEW, direct: true, directStatus }));

    expect(screen.getByText('admin.remoteDirectRefused')).toBeTruthy();
    expect(screen.getByText('admin.remoteDirectNoRouterHint')).toBeTruthy();
    expect(screen.getByText('Action not authorized (606)')).toBeTruthy();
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
