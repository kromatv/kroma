// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { useQuiet } from './quiet.hook';

function openedOn(answer: Promise<string>) {
  const queries = new QueryClient();
  void queries.query({ queryKey: ['home'], queryFn: () => answer });
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  return renderHook(() => useQuiet(), { wrapper });
}

describe('useQuiet', () => {
  it('turns true once the page has its answers', async () => {
    const home = deferred<string>();
    const { result } = openedOn(home.promise);
    const before = result.current;

    home.resolve('home');

    await waitFor(() => expect(result.current).toBe(true));
    expect(before).toBe(false);
  });
});
