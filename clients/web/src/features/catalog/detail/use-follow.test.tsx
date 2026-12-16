// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFollow } from './use-follow.hook';

const navigate = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(
  (): {
    user: null | { id: string; permissions: string[] };
    client: { monitoring: { get: ReturnType<typeof vi.fn> } };
  } => ({ user: null, client: { monitoring: { get: vi.fn() } } }),
);

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigate,
}));
vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => auth }));

let cache: QueryClient;

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <QueryClientProvider client={cache}>
      <I18nProvider locale="en">{children}</I18nProvider>
    </QueryClientProvider>
  );
}

const follow = (tmdbId: number | null) => renderHook(() => useFollow('movie', tmdbId), { wrapper });

beforeEach(() => {
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  auth.user = { id: 'u1', permissions: ['library.manage'] };
  auth.client.monitoring.get.mockReset().mockResolvedValue({});
  navigate.mockReset();
});

afterEach(() => {
  cache.clear();
});

describe('following a title from its page', () => {
  it('opens the page of a title already followed under Monitoring', async () => {
    const { result } = follow(693134);

    await waitFor(() => expect(result.current).not.toBeNull());
    result.current?.open();

    expect(result.current).toMatchObject({ icon: 'check', label: 'Monitoring' });
    expect(auth.client.monitoring.get).toHaveBeenCalledWith('movie', 693134);
    expect(navigate).toHaveBeenCalledWith({
      to: '/admin/monitoring/$kind/$tmdbId',
      params: { kind: 'movie', tmdbId: '693134' },
    });
  });

  it('offers to follow a title the server does not follow yet', async () => {
    auth.client.monitoring.get.mockRejectedValue(new Error('404'));

    const { result } = follow(693134);

    await waitFor(() => expect(result.current).toMatchObject({ icon: 'radar', label: 'Monitor' }));
  });

  it('is not offered to someone who does not look after the library', () => {
    auth.user = { id: 'u2', permissions: [] };

    const { result } = follow(693134);

    expect(result.current).toBeNull();
    expect(auth.client.monitoring.get).not.toHaveBeenCalled();
  });

  it('is not offered for a title with no TMDB id', () => {
    const { result } = follow(null);

    expect(result.current).toBeNull();
    expect(auth.client.monitoring.get).not.toHaveBeenCalled();
  });
});
