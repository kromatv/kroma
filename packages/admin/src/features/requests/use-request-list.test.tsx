import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ONE_PENDING } from '#admin/shared/titles/requests.fixture';

type Hear = (event: { type: string }) => void;

const server = vi.hoisted((): { say: Hear } => ({ say: () => undefined }));

vi.mock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/module-sdk')>()),
  useServerEvents: (hear: Hear) => {
    server.say = hear;
  },
}));

import { useRequestList } from '#admin/features/requests/use-request-list.hook';

it('reads the requests again once one of them changed, and on nothing else', async () => {
  const heard: string[] = [];
  const client = answeringClient({ 'GET /requests': { requests: [], counts: ONE_PENDING } }, heard);
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <ConsoleStage client={client}>{children}</ConsoleStage>
  );
  const { result } = renderHook(useRequestList, { wrapper });
  await waitFor(() => expect(result.current.data).toBeTruthy());

  act(() => server.say({ type: 'item.updated' }));
  expect(heard).toHaveLength(1);
  act(() => server.say({ type: 'request.updated' }));

  await waitFor(() => expect(heard).toHaveLength(2));
});
