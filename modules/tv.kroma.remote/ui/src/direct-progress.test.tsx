// @vitest-environment jsdom
import type { PublicRoute } from '@kromatv/client/network';
import { moduleHost } from '@kromatv/module-sdk/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DirectStatus } from './api.gen';
import { DirectProgress } from './direct-progress.component';

const ON_443: DirectStatus = {
  state: 'open',
  address: '81.2.69.160:443',
  behindAnotherRouter: false,
  certifiable: true,
};
const RETRY_MS = Date.UTC(2026, 11, 22, 4, 30);

function show(status: DirectStatus, route: PublicRoute = { state: 'closed' }) {
  const host = moduleHost({ 'GET /admin/network/public-route': route });
  render(<DirectProgress status={status} />, host);
  return host;
}

afterEach(cleanup);

describe('DirectProgress', () => {
  it('shows nothing while the direct way in is off', () => {
    show({ state: 'off', behindAnotherRouter: false, certifiable: false });

    expect(screen.queryByText(/admin\./)).toBeNull();
  });

  it('says why no port is open, with what the router answered', () => {
    show({
      state: 'refused',
      behindAnotherRouter: false,
      certifiable: false,
      detail: 'Action not authorized (606)',
    });

    expect(screen.getByText('admin.remoteDirectRefused')).toBeTruthy();
    expect(screen.getByText('admin.remoteDirectNoRouterHint')).toBeTruthy();
    expect(screen.getByText('Action not authorized (606)')).toBeTruthy();
  });

  it('says another router stands in front, and nothing about the port', () => {
    show({
      state: 'open',
      address: '192.168.0.10:4443',
      behindAnotherRouter: true,
      certifiable: false,
    });

    expect(
      screen.getByText('admin.remoteDirectAddress {"address":"https://192.168.0.10:4443"}'),
    ).toBeTruthy();
    expect(screen.getByText('admin.remoteDirectBehind')).toBeTruthy();
    expect(screen.queryByText('admin.remoteDirectOpenHint')).toBeNull();
  });

  it('says apps cannot use a port no certificate is checked on, and asks nothing', () => {
    const host = show({ ...ON_443, address: '81.2.69.160:4443', certifiable: false });

    expect(screen.getByText('admin.remoteDirectOpen')).toBeTruthy();
    expect(screen.getByText('admin.remoteDirectOpenHint')).toBeTruthy();
    expect(host.requests).toEqual([]);
  });

  it('blames no port when the router does not tell its address', () => {
    show({
      state: 'open',
      behindAnotherRouter: false,
      certifiable: false,
      detail: 'the router did not answer',
    });

    expect(screen.queryByText('admin.remoteDirectOpenHint')).toBeNull();
    expect(screen.getByText('the router did not answer')).toBeTruthy();
  });

  it('waits for the certificate, at an address that names no port', async () => {
    show(ON_443, { state: 'asking' });

    expect(await screen.findByText('admin.remoteDirectAsking')).toBeTruthy();
    expect(screen.getByText('admin.remoteDirectAskingHint')).toBeTruthy();
    expect(
      screen.getByText('admin.remoteDirectAddress {"address":"https://81.2.69.160"}'),
    ).toBeTruthy();
  });

  it('says apps connect once the certificate is signed', async () => {
    show(ON_443, { state: 'open', ip: '81.2.69.160', untilMs: RETRY_MS });

    expect(await screen.findByText('admin.remoteDirectReady')).toBeTruthy();
    expect(screen.getByText('admin.remoteDirectReadyHint')).toBeTruthy();
  });

  it('says why there is no certificate and when the next try is', async () => {
    show(ON_443, { state: 'refused', why: 'Timeout during connect', retryMs: RETRY_MS });

    expect(await screen.findByText('admin.remoteDirectNoCertificate')).toBeTruthy();
    expect(
      screen.getByText(/^admin\.remoteDirectNoCertificateHint \{"when":".*2026.*"\}$/),
    ).toBeTruthy();
    expect(screen.getByText('Timeout during connect')).toBeTruthy();
  });
});
