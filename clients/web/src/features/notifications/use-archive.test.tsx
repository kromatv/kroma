// @vitest-environment jsdom

import { NotificationId } from '@kromatv/client/notifications';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { useArchive } from './use-archive.hook';

const OLD = NotificationId.parse('old');

afterEach(() => {
  vi.restoreAllMocks();
});

function shelves(write: () => Promise<unknown>) {
  const notifications = { archiveRead: vi.fn(write), unarchive: vi.fn(write) };
  const runtime = createWebTestRuntime({ notifications });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={runtime.queryClient}>
      <WebRuntimeProvider value={runtime}>{children}</WebRuntimeProvider>
    </QueryClientProvider>
  );
  const refetched = vi.spyOn(runtime.queryClient, 'invalidateQueries');
  const { userQueries } = runtime.queries;
  const both = [userQueries.notifications(), userQueries.archivedNotifications()];
  return {
    notifications,
    refetched: () => refetched.mock.calls.map(([asked]) => asked?.queryKey),
    both: both.map((query) => query.queryKey),
    archive: renderHook(() => useArchive(), { wrapper }).result.current,
  };
}

it('reads both shelves again once a row came back', async () => {
  const { archive, notifications, refetched, both } = shelves(() => Promise.resolve({ unread: 0 }));

  await archive.unarchive(OLD);

  expect(notifications.unarchive).toHaveBeenCalledWith([OLD]);
  expect(refetched()).toEqual(both);
});

it('reads both shelves again after a refusal, and passes the refusal on', async () => {
  const { archive, refetched, both } = shelves(() => Promise.reject(new Error('offline')));

  await expect(archive.archiveRead()).rejects.toThrow('offline');

  expect(refetched()).toEqual(both);
});
