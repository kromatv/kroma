// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { NotificationId } from '@kromatv/client/notifications';
import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { usePressFlow } from './use-press.hook';

const seen = vi.hoisted(() => ({ navigate: vi.fn(), toast: vi.fn() }));

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => seen.navigate }));
vi.mock('@kromatv/ui/kit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui/kit')>()),
  toast: seen.toast,
}));

afterEach(() => {
  vi.clearAllMocks();
});

const N1 = NotificationId.parse('n1');

function flow(press: (...args: unknown[]) => Promise<unknown>) {
  const runtime = createWebTestRuntime({ notifications: { press: vi.fn(press) } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>
      <WebRuntimeProvider value={runtime}>
        <I18nProvider locale="en">{children}</I18nProvider>
      </WebRuntimeProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(() => usePressFlow(), { wrapper });
  return { run: result.current, press: runtime.client.notifications.press };
}

const answered = (href?: string) => () => Promise.resolve({ href, unread: 0, unseen: 0 });

it('presses the button on the server and stays put when it answers no destination', async () => {
  const { run, press } = flow(answered());
  const onNavigate = vi.fn();

  await run({ id: N1, action: 'approve' }, onNavigate);

  expect(press).toHaveBeenCalledWith(N1, 'approve');
  expect(onNavigate).not.toHaveBeenCalled();
  expect(seen.navigate).not.toHaveBeenCalled();
});

it('closes the drawer and goes where a link button answered', async () => {
  const { run } = flow(answered('/movies/ab12'));
  const onNavigate = vi.fn();

  await run({ id: N1, action: 'watch' }, onNavigate);

  expect(onNavigate).toHaveBeenCalledTimes(1);
  expect(seen.navigate).toHaveBeenCalledWith({ href: '/movies/ab12' });
});

it('says why the server refused the press', async () => {
  const refused = new KromaApiError(403, 'refused', { error: 'Only moderators decide.' });
  const { run } = flow(() => Promise.reject(refused));

  await run({ id: N1, action: 'deny' });

  expect(seen.toast).toHaveBeenCalledWith({
    message: 'Only moderators decide.',
    icon: 'alert-triangle',
  });
});
