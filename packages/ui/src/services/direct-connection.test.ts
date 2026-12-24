// @vitest-environment jsdom
import { recordingClient } from '@kromatv/client/test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDirectConnection } from './direct-connection.hook';

const LAN = 'http://192.168.1.2:4040';
const OFFER = { instanceId: 'srv-1', routes: [LAN], nonce: 'n1', answer: 'a1', sameNetwork: true };

afterEach(() => {
  vi.unstubAllGlobals();
});

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input.url;
}

function serverAt(network: { up: boolean }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = requestUrl(input);
      if (!network.up) {
        throw new TypeError('Failed to fetch');
      }
      const body = url.endsWith('/api/health')
        ? { status: 'ok', instanceId: 'srv-1' }
        : { answer: 'a1' };
      return new Response(JSON.stringify(body));
    }),
  );
  return recordingClient(() => ({ json: OFFER }), { baseUrl: 'https://kroma.example' }).client;
}

const IDLE = () => {};

describe('useDirectConnection', () => {
  it('takes the direct route once signed in and reports it', async () => {
    const client = serverAt({ up: true });

    const { result } = renderHook(() => useDirectConnection(client, true));

    await waitFor(() => expect(result.current.route).toBe(LAN));
    expect(client.route.api()).toBe(LAN);
  });

  it('stays on the configured base while signed out', async () => {
    const client = serverAt({ up: true });

    const { result } = renderHook(() => useDirectConnection(client, false));
    await act(() => Promise.resolve());

    expect(result.current.route).toBeUndefined();
    expect(client.route.direct()).toBeUndefined();
  });

  it('asks again when the shell says the network changed', async () => {
    const network = { up: false };
    const client = serverAt(network);
    let changed = IDLE;
    const onNetworkChange = (listener: () => void) => {
      changed = listener;
      return () => {};
    };
    const { result } = renderHook(() => useDirectConnection(client, true, { onNetworkChange }));
    await act(() => Promise.resolve());

    network.up = true;
    act(() => changed());

    await waitFor(() => expect(result.current.route).toBe(LAN));
  });

  it('connects when the person asks for it, and says what came of it', async () => {
    const network = { up: false };
    const client = serverAt(network);
    const { result } = renderHook(() => useDirectConnection(client, true));
    await act(() => Promise.resolve());

    network.up = true;
    const outcome = await act(() => result.current.connectNow());

    expect(outcome).toMatchObject({ kind: 'direct' });
    expect(result.current.route).toBe(LAN);
  });

  it('asks again when the shell says the server is back', async () => {
    const network = { up: false };
    const client = serverAt(network);
    const { result } = renderHook(() => useDirectConnection(client, true));
    await act(() => Promise.resolve());

    network.up = true;
    act(() => result.current.recheck());

    await waitFor(() => expect(result.current.route).toBe(LAN));
  });

  it('has no route and no answer before there is a server', async () => {
    const { result } = renderHook(() => useDirectConnection(null, false));

    const outcome = await result.current.connectNow();

    expect(result.current.route).toBeUndefined();
    expect(outcome).toEqual({ kind: 'unknown' });
  });
});
