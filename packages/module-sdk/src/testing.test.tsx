// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { apiErrorText } from '@kromatv/client';
import { ModuleId } from '@kromatv/client/modules';
import { useFetch } from './admin/hooks';
import { useServerEvents } from './events.hook';
import { moduleApiHook, useT } from './scope';
import { echoT, moduleHost } from './testing';

const useProbeApi = moduleApiHook((api) => ({
  owner: () => api.get('/probe/owner', ModuleId),
  save: (name: string) => api.post('/probe/save', { name }),
}));

function useOwner() {
  const probe = useProbeApi();
  return useFetch(['probe'], () => probe.owner());
}

function useLastTick(): number | null {
  const [last, setLast] = useState<number | null>(null);
  useServerEvents<{ type: 'probe.tick'; n: number }>((e) => {
    if (e.type === 'probe.tick') {
      setLast(e.n);
    }
  });
  return last;
}

describe('echoT', () => {
  it('answers a key with the key itself', () => {
    expect(echoT('probe.title')).toBe('probe.title');
  });

  it('writes the variables as JSON after the key', () => {
    expect(echoT('probe.count', { n: 2, name: 'a' })).toBe('probe.count {"n":2,"name":"a"}');
  });
});

describe('a module hook under the test host', () => {
  it('translates through useT by echoing the key', () => {
    const { result } = renderHook(() => useT(), moduleHost());

    expect(result.current('probe.count', { n: 2 })).toBe('probe.count {"n":2}');
  });

  it('reads what the test answered at the path the module names', async () => {
    const host = moduleHost({ 'GET /probe/owner': 'tv.kroma.owner' });

    const { result } = renderHook(() => useOwner(), host);

    await waitFor(() => expect(result.current.data).toBe('tv.kroma.owner'));
  });

  it('records the route and the body of what the module sent', async () => {
    const host = moduleHost({ 'POST /probe/save': null });
    const { result } = renderHook(() => useProbeApi(), host);

    await act(() => result.current.save('first'));

    expect(host.requests).toEqual([{ route: 'POST /probe/save', body: { name: 'first' } }]);
  });

  it('answers an error as a failure carrying its message', async () => {
    const host = moduleHost({ 'GET /probe/owner': new Error('indexer down') });

    const { result } = renderHook(() => useOwner(), host);

    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(apiErrorText(result.current.error, 'fallback')).toBe('indexer down');
  });

  it('fails a request nobody answered', async () => {
    const { result } = renderHook(() => useOwner(), moduleHost());

    await waitFor(() => expect(result.current.failed).toBe(true));
  });

  it('hands an emitted server event to the module', async () => {
    const host = moduleHost();
    const { result } = renderHook(() => useLastTick(), host);

    act(() => host.emit('probe.tick', { n: 7 }));

    await waitFor(() => expect(result.current).toBe(7));
  });
});
